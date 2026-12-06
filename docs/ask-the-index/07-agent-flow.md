# ClimateIQ Agent: how a question is answered

Code: `backend/ask_api/agent/loop.py` (the loop), `agent/prompt.py` (system prompt, triage and finishing tools),
`tools/registry.py` (data tools). No framework: a plain loop written by us.

## The whole flow

```mermaid
flowchart TD
    Q(["💬 Visitor question"]) --> A & B & C

    subgraph SENT ["📦 Step 1 · Sent to the LLM"]
        A["📜 System prompt"]
        B["💬 The question"]
        C["📝 Triage form"]
    end

    A & B & C --> V{"In scope?"}
    V -- No --> X1(["🚫 Fixed message"])
    V -- Yes --> M

    subgraph LOOP ["🔁 Step 2 · Tool loop, up to 8 turns"]
        M["🤖 LLM picks a tool"] --> K{"Which tool?"}
        K -- "data tool" --> R["⚙️ Our code runs it"]
        R -- "result goes back" --> M
    end

    R -.-> T1 & T2 & T3 & T4 & T5

    subgraph TOOLS ["🧰 Step 3 · The 24 data tools"]
        T1["🔎 Lookup<br/>find_place<br/>resolve_hazard<br/>resolve_period<br/>data_coverage<br/>list_places"]
        T2["📍 One place<br/>get_snapshot<br/>get_extremes<br/>get_month_profile<br/>get_series<br/>get_trend<br/>compare_periods<br/>count_exceedances"]
        T3["🗺️ Many places<br/>rank_places<br/>filter_places<br/>compare_places<br/>compare_to_parent<br/>spread_within<br/>neighbours"]
        T4["🌀 Disasters<br/>find_events<br/>get_event<br/>event_signal"]
        T5["📖 How it works<br/>explain_index<br/>explain_place_method<br/>explain_value"]
    end

    K -- "final_answer" --> E

    subgraph FIN ["✅ Step 4 · Checking the final answer"]
        E{"Empty answer?"}
        N{"Every number found<br/>in a tool result?"}
        CUT["✂️ Cut sentences with<br/>unmatched numbers"]
        CAUSE["✂️ Cut cause claims<br/>e.g. due to climate change"]
        BUILD["🧱 Build the report<br/>headline + up to 3 paragraphs<br/>tables and charts from tool results<br/>follow-ups and notes"]
        E -- No --> N
        N -- Yes --> CAUSE
        N -- "No, 2nd time" --> CUT
        CUT --> CAUSE
        CAUSE --> BUILD
    end

    E -- "Yes, 1st time" --> RE1(["↩️ Back to the LLM:<br/>use the tools, try again"])
    N -- "No, 1st time" --> RE2(["↩️ Back to the LLM:<br/>rewrite with real numbers"])
    BUILD --> REP(["📊 Report on the page<br/>labelled verified · repaired · stripped"])
    K -- "ask_user" --> ASK(["❓ Ask the visitor"])
    K -- "out_of_scope" --> X2(["🚫 Fixed message"])

    ASK -. "visitor picks an option:<br/>same question asked again" .-> Q
    REP -. "visitor asks a follow-up<br/>(last 3 Q&A sent along)" .-> Q

    classDef q fill:#E6F1FB,stroke:#185FA5,color:#0C447C
    classDef llm fill:#EEEDFE,stroke:#534AB7,color:#3C3489
    classDef code fill:#F1EFE8,stroke:#5F5E5A,color:#444441
    classDef tool fill:#FAEEDA,stroke:#854F0B,color:#633806
    classDef go fill:#E1F5EE,stroke:#0F6E56,color:#085041
    classDef check fill:#FAECE7,stroke:#993C1D,color:#712B13
    classDef stop fill:#FAECE7,stroke:#993C1D,color:#712B13
    class Q q
    class A,B,C,V,M,K llm
    class R,CUT,CAUSE,BUILD code
    class E,N check
    class RE1,RE2 llm
    class T1,T2,T3,T4,T5 tool
    class REP,ASK go
    class X1,X2 stop
    style SENT fill:#F8F8FC,stroke:#AFA9EC,color:#3C3489
    style LOOP fill:#F8F8FC,stroke:#AFA9EC,color:#3C3489
    style TOOLS fill:#FFFBF3,stroke:#EF9F27,color:#633806
    style FIN fill:#FDF7F4,stroke:#F0997B,color:#712B13
```

The dashed arrows are the outer loop, through the visitor: each one is a new request that starts again at the
top. After "Ask the visitor", the page re-sends the same question with the chosen place attached, so `find_place`
returns it straight away. After a report, a follow-up goes back with the last 3 questions and answers.

The 3 finishing tools (`final_answer`, `ask_user`, `out_of_scope`) end the inner loop. If the loop runs out of turns,
the LLM is made to call `final_answer` once more with what it has, and that answer goes through the same Step 4.

**Step 4 in words**
- **Empty answer:** sent back once to the LLM to use the tools and try again.
- **Number check:** every number in the headline and paragraphs must appear in a tool result. If not, the LLM is
  asked once to rewrite. If numbers still don't match, those sentences are cut.
- **Cause claims** ("due to climate change") are cut.
- **Building the report (our code, not the LLM):** the headline and up to 3 paragraphs come from the LLM; the
  tables and charts are built by our code from the tool results the LLM listed (the first 4 if it listed none);
  up to 3 follow-up questions are kept if their numbers check out; notes from the tools are added.
- The report says whether the text was **verified** (passed first time), **repaired** (passed after the rewrite)
  or **stripped** (sentences were cut).

## Details

What the LLM gets on the first call: the **system prompt**, the **question** (with the last 3 questions and
answers in front of it for a follow-up), and **one tool, `triage`**, which it must fill in:

| Field | Meaning |
|---|---|
| `in_scope` | yes / no: can this site answer it? |
| `kinds` | one or more of: snapshot, disaster_event, extremes, trend, compare_periods, count, rank, filter, compare_places, neighbours, spread, explain (recorded only) |
| `reason` | one short sentence (recorded only) |

## The tools

On every loop turn the LLM may call any of these. The system prompt only suggests which to use.

**Lookup and helpers**

| Tool | What it does |
|---|---|
| `find_place` | Turns a typed place name into a place id (country, state, district, or a town/village/PIN inside a district). |
| `resolve_hazard` | Maps an everyday word (flood, heatwave, cyclone) to the index's hazards, or says it isn't measured. |
| `resolve_period` | Checks a period against the data and gives its label. Rarely needed. |
| `data_coverage` | Says what the index has for a place: hazards, date range, coastal or not. |
| `list_places` | Lists the places inside a state or country (optionally coastal or inland only). |

**One place**

| Tool | What it does |
|---|---|
| `get_snapshot` | One place, one year/season/month: overall and per-hazard scores, compared with every other year. |
| `get_extremes` | A place's most extreme (or mildest) months or years for one hazard. |
| `get_month_profile` | Every month of one year at one place; names the highest month. |
| `get_series` | Year-by-year scores of one hazard at one place (line chart). |
| `get_trend` | Is a hazard rising or falling: change per decade, first 10 vs last 10 years. |
| `compare_periods` | Two periods at one place: the average of each and the difference. |
| `count_exceedances` | Counts months above (or below) a score, lists the years, gives the latest one. |

**Many places**

| Tool | What it does |
|---|---|
| `rank_places` | Ranks all places in a country or state by a hazard, in one call. |
| `filter_places` | Finds every place meeting all given conditions in a period. |
| `compare_places` | Puts 2 to 4 places side by side: averages, trend, chart, biggest differences. |
| `compare_to_parent` | A state's districts against the state as a whole. |
| `spread_within` | How much a state's districts differ: highest, lowest, middle, range. |
| `neighbours` | One place next to the places around it and its state. |

**Disasters**

| Tool | What it does |
|---|---|
| `find_events` | Searches past disasters by place, type, years or name. |
| `get_event` | One disaster in full: type, dates, impacts, where it struck. |
| `event_signal` | What the index recorded where and when the disaster struck. |

**How the index works**

| Tool | What it does |
|---|---|
| `explain_index` | How the index is built, from the website's About pages. |
| `explain_place_method` | How one place's index is put together (coastal, inland, landlocked). |
| `explain_value` | What a score means: its band and a plain sentence. |

**Finishing tools (end the loop)**

| Tool | What happens |
|---|---|
| `final_answer` | Headline, short sections, tables to show, follow-ups. Numbers are checked against tool results first. |
| `ask_user` | Asks the visitor one question, e.g. which of several places they mean. |
| `out_of_scope` | The data can't answer it: fixed message with example questions. |

## Guardrails in the loop

- At most 8 turns and 12 data tool calls; then the LLM must call `final_answer`.
- The same tool with the same inputs isn't run twice; after 2 repeats the LLM must finish.
- A reply without any tool gets one nudge, then the request fails.
- Every number in the final answer must appear in a tool result: one rewrite, then bad sentences are cut.
- Sentences claiming a cause ("due to climate change") are removed.
