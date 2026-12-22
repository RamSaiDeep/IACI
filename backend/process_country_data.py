"""Build the static climate JSON the frontend serves, for every country.

The country-independent successor to `process_iaci_data.py`. Everything that
differs between countries is declared in `countries.py`; nothing here branches
on a country name.

    projects/<project>/derived/
        composite/regional/  <prefix>_<level>.zarr    the values
        spatial/crosswalks/  <level>_crosswalk.parquet the names and parentage

            |  this script
            v

    frontend/public/data/
        countries.json                 the manifest the frontend boots from
        <country>/country.json         {"fields": [...], "rows": [[period, ...]]}
        <country>/<level>.json         {"fields": [...], "regions": {NAME: [...]}}
        <country>/<level>/<parent>.json  one file per parent region

OUTPUT SHAPE IS UNCHANGED. Rows are `[YYYYMM, ...values]` ordered per `fields`,
rounded, with `null` for anything unmeasured -- never `0`, which the frontend
would draw as a real reading of "normal". Rows that are entirely null are
dropped, which is how the unobserved tail of the current year disappears
instead of rendering as empty months.

WRITING IS ADDITIVE. This writes under `data/<country>/` and leaves the
existing India files (`india_data.json`, `state_data.json`, `districts/`)
untouched, so the current frontend keeps working while the new layout is
brought up beside it.
"""

import glob
import json
import os
import re
import sys
import warnings

import numpy as np
import pandas as pd
import zarr

from countries import COUNTRIES, child_levels, level_of

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.dirname(BACKEND_DIR)
OUTPUT_ROOT = os.path.join(REPO_DIR, "frontend", "public", "data")
GEOJSON_ROOT = os.path.join(REPO_DIR, "frontend", "public", "geojson")

# z-scores are read to 2 decimals in the UI; 3 keeps headroom and cuts the
# payload by roughly 4x versus full float repr.
PRECISION = 3

# Words that carry no identity when reconciling a parent name written two ways
# ("ANDAMAN AND NICOBAR ISLANDS" vs "ANDAMAN & NICOBAR").
NOISE_WORDS = {"AND", "THE", "ISLANDS", "ISLAND", "OF"}


# Keys in a level spec that tell THIS SCRIPT where to read, and mean nothing to
# a browser: the shapefile stem, which of its attribute fields hold the name,
# the parent and the id, and the prefix that builds a region_id. They are
# stripped from the manifest so it stays a description of the data on offer
# rather than a dump of build configuration.
BUILD_ONLY_KEYS = ("layer", "id_prefix", "derive_from", "parent_from_geojson")


def for_manifest(spec: dict, **extra) -> dict:
    kept = {
        key: value
        for key, value in spec.items()
        if not (key in BUILD_ONLY_KEYS or key.startswith("layer_"))
    }
    return {**kept, **extra}


def derived_dir(country: dict) -> str:
    """The pipeline's `derived` root for one country's project.

    `<COUNTRY>_DERIVED_DIR` overrides, then a local copy, then the pipeline's
    own `IACI_DERIVED_ROOT` -- the same variable its project.toml reads, so
    the two repos agree on where the stores are without either naming a disk.
    """
    project = country["project"]
    root = os.environ.get("IACI_DERIVED_ROOT")
    candidates = [
        os.environ.get(f"{project.upper()}_DERIVED_DIR"),
        os.environ.get("IACI_DERIVED_DIR") if project == "india" else None,
        os.path.join(BACKEND_DIR, "data", "derived", project),
        os.path.join(root, project, "derived") if root else None,
    ]
    for path in candidates:
        if path and os.path.isdir(path):
            return path
    raise SystemExit(
        f"No derived directory found for {country['name']}. Set "
        f"IACI_DERIVED_ROOT to the pipeline's derived root, or point "
        f"{project.upper()}_DERIVED_DIR straight at {project}/derived."
    )


def normalize_name(name) -> str:
    return str(name).strip().upper() if name is not None else ""


def slugify(name: str) -> str:
    """Region name -> file stem. Must match the frontend's slug helper."""
    slug = "".join(c if c.isalnum() else "_" for c in str(name).lower())
    return "_".join(filter(None, slug.split("_")))


def name_tokens(name: str) -> frozenset:
    words = re.findall(r"[A-Z0-9]+", normalize_name(name).replace("&", " AND "))
    return frozenset(w for w in words if w not in NOISE_WORDS)


def safe(value):
    """Round for the wire, or None for NaN -- serialized as null, never 0."""
    return None if np.isnan(value) else round(float(value), PRECISION)


def write_json(path: str, payload: dict) -> int:
    """Minified -- these are wire files, not source."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, separators=(",", ":"))
    return os.path.getsize(path)


def mb(n_bytes: int) -> str:
    return f"{n_bytes / 1e6:.2f} MB"


# ---------------------------------------------------------------------------
# WHEN THE PIPELINE DID NOT PRODUCE A LEVEL
# ---------------------------------------------------------------------------
# Two optional keys in countries.py, used for the UK, whose pipeline wrote
# country and county stores only:
#
#   "parent_from_geojson": True   on a child level whose crosswalk has no
#       parent column. The parent is read from the level's boundary files
#       (frontend/public/geojson/<country>/<level>/*.json), which carry it as
#       the `parent` property. Run process_country_boundaries.py first.
#
#   "derive_from": "<child level>"   on a level that has no store. Its values
#       are built from the child level: each component is the AREA-WEIGHTED
#       mean of the children that have it (so sea level averages only the
#       coastal children), and the composite is the mean of those components
#       with T10S negated,
#       formed only where every land component exists -- the same rule the
#       pipeline applies to a region.
#
# The derived values are an approximation of what the pipeline would compute
# from grid cells directly. Say so wherever they are shown.


def geojson_features(slug: str, level_id: str) -> list:
    folder = os.path.join(GEOJSON_ROOT, slug, level_id)
    paths = sorted(glob.glob(os.path.join(folder, "*.json")))
    if not paths:
        raise SystemExit(
            f"no boundary files in {folder}. Run "
            f"`python backend/process_country_boundaries.py {slug}` first."
        )
    features = []
    for path in paths:
        with open(path, encoding="utf-8") as handle:
            features += json.load(handle)["features"]
    return features


def geojson_parents(slug: str, level_id: str) -> dict:
    """Normalized region name -> parent name, from the boundary files."""
    return {
        normalize_name(f["properties"]["name"]): f["properties"]["parent"]
        for f in geojson_features(slug, level_id)
    }


def geojson_areas(slug: str, level_id: str) -> dict:
    """Normalized region name -> area in km^2, for weighting."""
    import geopandas as gpd  # only needed for derived levels

    frame = gpd.GeoDataFrame.from_features(geojson_features(slug, level_id), crs="EPSG:4326")
    areas = frame.to_crs("EPSG:6933").area / 1e6  # equal-area projection
    return {normalize_name(n): float(a) for n, a in zip(frame["name"], areas)}


def derive_rows(child, indices, weights, fields, index_field, years, months) -> list:
    """Rows for one derived region, from its children at `indices`."""
    w = np.array([weights.get(child.names[i], np.nan) for i in indices], dtype=float)
    if np.isnan(w).any():
        # A child with no boundary gets the average weight rather than none.
        w = np.where(np.isnan(w), np.nanmean(w) if not np.isnan(w).all() else 1.0, w)

    values = {}
    for field, array in zip(child.fields, child.arrays):
        if field == index_field:
            continue
        sub = np.asarray(array[:, :, indices], dtype=float)
        present = ~np.isnan(sub)
        weight_sum = (present * w).sum(axis=2)
        total = np.where(present, sub, 0.0) @ w
        values[field] = np.where(weight_sum > 0, total / np.where(weight_sum > 0, weight_sum, 1), np.nan)

    components = [f for f in fields if f != index_field]
    land = [f for f in components if f != "SS"]
    # Cold extremes (T10S) are subtracted, as in the pipeline's composite formula.
    stack = np.stack([-values[f] if f == "T10S" else values[f] for f in components], axis=-1)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN months
        composite = np.nanmean(stack, axis=-1)
    complete = np.all([~np.isnan(values[f]) for f in land], axis=0)
    values[index_field] = np.where(complete, composite, np.nan)

    rows = []
    for y_idx, year in enumerate(years):
        for m_idx, month in enumerate(months):
            row = [safe(values[f][y_idx, m_idx]) for f in fields]
            if any(v is not None for v in row):
                rows.append([int(year) * 100 + int(month), *row])
    return rows


class Level:
    """One level's store, its region names, and its parentage."""

    def __init__(self, country, spec, roots):
        self.spec = spec
        self.id = spec["id"]
        self.fields = country["fields"]

        store_path = os.path.join(roots["composite"],
                                  f"{country['store_prefix']}_{self.id}.zarr")
        if not os.path.isdir(store_path):
            raise SystemExit(f"missing store {store_path}")
        self.store = zarr.open(store_path)

        crosswalk_path = os.path.join(roots["crosswalks"], f"{self.id}_crosswalk.parquet")
        if not os.path.isfile(crosswalk_path):
            raise SystemExit(f"missing crosswalk {crosswalk_path}")
        self.crosswalk = pd.read_parquet(crosswalk_path)

        missing = [f for f in self.fields if f not in self.store]
        if missing:
            raise SystemExit(
                f"{os.path.basename(store_path)} has no {missing}; "
                f"countries.py declares fields {self.fields}"
            )

        pairs = self.crosswalk[["region_id", "region_name"]].drop_duplicates()
        conflicting = pairs["region_id"].duplicated()
        if conflicting.any():
            raise SystemExit(
                f"{self.id}_crosswalk.parquet names "
                f"{pairs.loc[conflicting, 'region_id'].tolist()[:5]} more than once"
            )
        self.name_of = dict(zip(pairs["region_id"].astype(str), pairs["region_name"]))

        self.region_ids = [str(r) for r in self.store["region_id"][:]]
        unknown = [r for r in self.region_ids if r not in self.name_of]
        if unknown:
            raise SystemExit(
                f"{self.id} store carries region_id(s) absent from its crosswalk: "
                f"{unknown[:5]} -- store and crosswalk are out of step"
            )
        self.names = [normalize_name(self.name_of[r]) for r in self.region_ids]
        self.arrays = [self.store[f][:] for f in self.fields]

        # WHAT THE REGION DICT IS KEYED BY. Names are the default and read
        # well, but they are only usable where they are unique. A level that
        # declares `"key": "id"` is keyed by region_id instead, and ships the
        # display names beside the values so the UI loses nothing.
        self.key_by_id = spec.get("key") == "id"
        self.keys = list(self.region_ids) if self.key_by_id else self.names
        self.labels = {
            r: str(self.name_of[r]).strip() for r in self.region_ids
        }
        self.meta = self.carried_metadata(spec.get("carry", ()))

    def carried_metadata(self, fields) -> dict:
        """region_id -> the level's carried attributes, straight off the crosswalk.

        These are per-region constants -- municipality type, the source
        shapefile's own row id -- so they are read once here rather than
        repeated on every monthly row.
        """
        wanted = [f for f in fields if f in self.crosswalk.columns]
        if not wanted:
            return {}
        frame = self.crosswalk[["region_id", *wanted]].drop_duplicates("region_id")
        out = {}
        for row in frame.itertuples(index=False):
            values = {}
            for field in wanted:
                value = getattr(row, field)
                if pd.isna(value):
                    values[field] = None
                elif isinstance(value, (int, np.integer)):
                    values[field] = int(value)
                elif isinstance(value, (float, np.floating)):
                    values[field] = int(value) if float(value).is_integer() else float(value)
                else:
                    values[field] = str(value).strip()
            out[str(row.region_id)] = values
        return out

    def annotate(self, payload: dict, keys) -> dict:
        """Add the names and metadata for `keys`, where the level is id-keyed."""
        if not self.key_by_id:
            return payload
        selected = [k for k in keys]
        payload["names"] = {k: self.labels[k] for k in selected}
        if self.meta:
            payload["meta"] = {k: self.meta[k] for k in selected if k in self.meta}
        return payload

    def rows_for(self, index: int, years, months) -> list:
        rows = []
        for y_idx, year in enumerate(years):
            for m_idx, month in enumerate(months):
                values = [safe(a[y_idx, m_idx, index]) for a in self.arrays]
                if any(v is not None for v in values):
                    rows.append([int(year) * 100 + int(month), *values])
        return rows

    def parent_name_of(self) -> dict:
        """region_id -> the raw parent name its crosswalk carries."""
        field = self.spec["parent_field"]
        if field not in self.crosswalk.columns and getattr(self, "geo_parents", None):
            return {
                r: self.geo_parents.get(normalize_name(self.name_of[r]))
                for r in self.region_ids
            }
        if field not in self.crosswalk.columns:
            raise SystemExit(
                f"{self.id}_crosswalk.parquet has no {field!r}; countries.py "
                f"declares it as the parent field. It carries "
                f"{sorted(self.crosswalk.columns)}"
            )
        pairs = self.crosswalk[["region_id", field]].drop_duplicates()
        return dict(zip(pairs["region_id"].astype(str), pairs[field]))


def process(slug: str, country: dict) -> dict:
    print(f"\n=== {country['name']} ({country['index_code']}) ===")
    root = derived_dir(country)
    roots = {
        "composite": os.path.join(root, "composite", "regional"),
        "crosswalks": os.path.join(root, "spatial", "crosswalks"),
    }
    for label, path in roots.items():
        if not os.path.isdir(path):
            raise SystemExit(f"{root} has no {label}")
    print(f"reading {root}")

    out_dir = os.path.join(OUTPUT_ROOT, slug)
    levels = {
        spec["id"]: Level(country, spec, roots)
        for spec in country["levels"]
        if not spec.get("derive_from")
    }
    for spec in country["levels"]:
        if spec.get("parent_from_geojson") and spec["id"] in levels:
            levels[spec["id"]].geo_parents = geojson_parents(slug, spec["id"])
            print(f"  {spec['id']}: parent {spec['parent']} read from the boundary files")

    country_level = levels["country"]
    years = list(country_level.store["year"][:])
    months = list(country_level.store["month"][:])
    fields = country["fields"]

    manifest_levels = []
    children_of = {}

    # --- the country itself: one series, no region keys ---------------------
    rows = country_level.rows_for(0, years, months)
    size = write_json(os.path.join(out_dir, "country.json"), {"fields": fields, "rows": rows})
    print(f"  country      {len(rows)} periods ({rows[0][0]}-{rows[-1][0]}) -> {mb(size)}")
    manifest_levels.append(for_manifest(levels["country"].spec, file="country.json"))

    # --- levels with no parent split: one file listing every region ---------
    for spec in country["levels"]:
        if spec["id"] == "country" or spec.get("parent_field") or spec.get("derive_from"):
            continue
        level = levels[spec["id"]]
        regions = {
            key: level.rows_for(i, years, months)
            for i, key in enumerate(level.keys)
        }
        payload = level.annotate({"fields": fields, "regions": regions}, regions)
        size = write_json(os.path.join(out_dir, f"{spec['id']}.json"), payload)
        print(f"  {spec['id']:12s} {len(regions)} regions -> {mb(size)}")
        manifest_levels.append(for_manifest(spec, file=f"{spec['id']}.json"))

    # --- levels split one file per parent region ----------------------------
    for spec in child_levels(country):
        level = levels[spec["id"]]
        parent_raw = level.parent_name_of()
        if spec["parent"] in levels:
            parent_names = levels[spec["parent"]].names
        else:  # the parent level is derived: its regions are whatever parents occur
            parent_names = sorted({normalize_name(v) for v in parent_raw.values() if v})
        canonical = {name_tokens(n): n for n in parent_names}

        grouped, unmapped = {}, []
        grouped_idx = {}
        for i, region_id in enumerate(level.region_ids):
            raw = parent_raw.get(region_id)
            resolved = canonical.get(name_tokens(raw))
            if resolved is None:
                resolved = normalize_name(raw)
                unmapped.append(f"{level.labels[level.region_ids[i]]} ({raw})")
            grouped.setdefault(resolved, {})[level.keys[i]] = level.rows_for(i, years, months)
            grouped_idx.setdefault(resolved, []).append(i)

        if unmapped:
            print(f"  ! {len(unmapped)} {spec['id']} rows have no canonical "
                  f"{spec['parent']}: {', '.join(unmapped[:4])}"
                  f"{' ...' if len(unmapped) > 4 else ''}")

        total, written = 0, set()
        sub_dir = os.path.join(out_dir, spec["id"])
        for parent_name, regions in sorted(grouped.items()):
            stem = f"{slugify(parent_name)}.json"
            written.add(stem)
            payload = level.annotate({"fields": fields, "regions": regions}, regions)
            total += write_json(os.path.join(sub_dir, stem), payload)

        # Drop files an earlier run wrote under a spelling nothing writes now.
        for stale in sorted(set(os.listdir(sub_dir)) - written):
            if stale.endswith(".json"):
                os.remove(os.path.join(sub_dir, stale))
                print(f"  - removed stale {spec['id']}/{stale}")

        print(f"  {spec['id']:12s} {sum(len(v) for v in grouped.values())} regions "
              f"across {len(grouped)} {spec['parent']} files -> {mb(total)}")
        manifest_levels.append(for_manifest(spec, dir=spec["id"]))
        children_of[spec["id"]] = grouped_idx

    # --- levels with no store, built from their children --------------------
    for spec in country["levels"]:
        source = spec.get("derive_from")
        if not source:
            continue
        child = levels[source]
        weights = geojson_areas(slug, source)
        missing = [child.names[i] for i in range(len(child.names)) if child.names[i] not in weights]
        if missing:
            print(f"  ! {len(missing)} {source} regions have no boundary to weight by "
                  f"(given the average weight): {', '.join(missing[:4])}")
        regions = {
            parent: derive_rows(child, idx, weights, fields, country["index_code"], years, months)
            for parent, idx in sorted(children_of[source].items())
        }
        size = write_json(os.path.join(out_dir, f"{spec['id']}.json"),
                          {"fields": fields, "regions": regions})
        print(f"  {spec['id']:12s} {len(regions)} regions DERIVED from {source} "
              f"(area-weighted) -> {mb(size)}")
        manifest_levels.append(for_manifest(spec, file=f"{spec['id']}.json"))

    order = [lv["id"] for lv in country["levels"]]
    manifest_levels.sort(key=lambda lv: order.index(lv["id"]))

    return {
        "slug": slug,
        "name": country["name"],
        "indexCode": country["index_code"],
        "indexName": country["index_name"],
        "fields": fields,
        "levels": manifest_levels,
        "geojson": country["geojson"],
        "periods": {"first": int(rows[0][0]), "last": int(rows[-1][0])},
    }


def main(argv):
    requested = argv[1:] or list(COUNTRIES)
    unknown = [c for c in requested if c not in COUNTRIES]
    if unknown:
        raise SystemExit(f"unknown country {unknown}; known: {sorted(COUNTRIES)}")

    manifest = {}
    for slug in requested:
        manifest[slug] = process(slug, COUNTRIES[slug])

    # The manifest is merged, not replaced, so regenerating one country does not
    # delete another's entry.
    manifest_path = os.path.join(OUTPUT_ROOT, "countries.json")
    existing = {}
    if os.path.isfile(manifest_path):
        with open(manifest_path, encoding="utf-8") as handle:
            existing = json.load(handle)
    existing.update(manifest)
    write_json(manifest_path, existing)
    print(f"\nmanifest -> {manifest_path}  ({', '.join(sorted(existing))})")


if __name__ == "__main__":
    main(sys.argv)
