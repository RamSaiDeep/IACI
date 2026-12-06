# ClimateIQ Agent: demo prompts

For presenting the agent on https://climateindex.sssia.org (home page → **ClimateIQ Agent**).

The demo tells one story: **the index sees real disasters, shows long-term change, and stays honest.**
Every number quoted under "What they'll see" was checked against the published data on 2026-12-06 by calling the
agent's tools directly (no model). The model's wording will differ; the numbers should not.

## Before the demo (5 minutes)

1. **Wake the API.** It runs on Render's free plan, which sleeps when idle; the first request can take
   about a minute. Open https://climateiq-agent-api.onrender.com/health a few minutes before and wait
   until it shows `"ok": true`.
2. **Set the key.** Click **Set API key** and choose a provider:
   - **Most reliable:** Anthropic (Claude) or Google Gemini with your own key.
   - **Free:** OpenRouter with `google/gemma-4-31b-it:free`. Slower (30–60 s per answer), 50 questions a day.
3. **Warm up** with prompt 1 so the first answer the audience sees is fast.
4. Keep **India** selected unless a prompt says otherwise. Start a **new chat** for each act so earlier answers
   don't steer the next one.

## Act 1: the index sees real disasters

The events database (`backend/ask_api/reference/events.csv`) holds **1,570 events** across India (GDACS, from 2000),
Nepal (BIPAD portal), and the UK (Met Office named storms). Still, GDACS does not include every Indian disaster
(e.g. June 2013 Uttarakhand is missing) and occasionally tags a different state than expected (e.g. Cyclone Michaung
is tagged only to Andhra Pradesh, not Tamil Nadu). For the prompts below, ask about the place and month and name the
event yourself; use the **Stronger showcase prompts** below (or Act 3) when you want to show event lookup end to end.

1. **How unusual was July 2005 in Mumbai?**
   *Event: the 26 July 2005 deluge (944 mm in a day at Santacruz).*
   What they'll see: heavy rainfall **2.14 (Severe), the 2nd highest July in 36 years** for Mumbai (since surpassed by
   **July 2026** at **12.2**).

2. **How unusual was June 2013 in Uttarakhand?**
   *Event: the Kedarnath floods.*
   What they'll see: heavy rainfall **3.37 (Severe), the highest June in 36 years**, at the scale of a whole state.

3. **How was August 2018 for Kerala?**
   *Event: Kerala's worst floods in a century.*
   What they'll see: heavy rainfall **2.79 (Severe), the 2nd highest August in 36 years**.

4. **How was May 2021 in Mumbai?**
   *Event: Cyclone Tauktae passed Mumbai on 17 May.*
   What they'll see: overall index **2.52 (Severe), the highest May in 36 years**; **sea level 6.23 (Extreme)** and
   **heavy rainfall 5.38 (Extreme)**, both records; strong wind **2.42 (Severe)**. Good for showing how one storm moves
   several hazards at once.

5. **How was December 2023 for Chennai?**
   *Event: Cyclone Michaung.*
   What they'll see: heavy rainfall **4.1 (Extreme), the highest December in 35 years**; overall **1.15**, the 2nd
   highest. *(Keep asking by place and month here—GDACS tags Cyclone Michaung only to Andhra Pradesh.)*

6. **How was September 2024 in Kathmandu?** *(switch to Nepal, or just ask; it finds the place)*
   *Event: the 27–28 September floods in the Kathmandu valley.*
   What they'll see: overall **2.52 (Severe)** and heavy rainfall **5.4 (Extreme)**, both **the highest September in 35
   years** (plus extreme heat **5.15, 2nd highest**).

## Act 2: is it changing?

7. **Is extreme heat rising in Kerala?**
   What they'll see: rising about **0.42 per decade**; 1991–2000 averaged **−0.28**, 2016–2025 averaged **+0.80**.

8. **Which Indian states have seen extreme heat rise fastest since 1991?**
   What they'll see: a ranked chart led by **Andaman & Nicobar (0.51), Mizoram (0.50), Tripura (0.50), Goa (0.48), and
   Manipur (0.42)** per decade. The talking point: it's not the famously hot plains; it's the humid northeast and the
   coasts, where hot days used to be rare *for those places*.

9. **Is Nepal warming faster than the UK?**
   What they'll see: extreme heat rising about **0.35 per decade in Nepal vs 0.24 in the UK**. The agent should say
   each country is measured against its own normal: this compares how fast each is moving away from it, not which is
   hotter.

## Act 3: the UK, and the events database

10. **What did the index record during Storm Frank?** *(UK selected)*
    *Event: the winter 2015–16 floods in Scotland and northern England.*
    What they'll see: the event card from the Met Office (29 December 2015, Scotland), then **sea level 1.99 in Scotland,
    the 2nd highest in 35 years** for December (overall **1.08, Highest of 35 years**; strong wind **1.67**; heavy
    rainfall **1.28**). *(Note: avoid asking for **Storm Isha** by name without UK context—a substring match on `"isha"`
    also hits `"Odisha"` in Indian events.)*

11. **How was February 2020 for England?**
    *Event: Storms Ciara and Dennis, a week apart (not in the Met Office subset of `events.csv`, so ask by month).*
    What they'll see: strong wind **2.46 (Severe), the highest February in 36 years**.

## Act 4: the teaching moment

12. **What was Kerala's most extreme rainfall month on record?**
    What they'll see: **January 2021 (5.2, Extreme)**, not August 2018. Use it to explain the key idea: every month is
    judged against *that month's* normal. A wet January in Kerala is far rarer than a wet August, so it scores higher.
    The index measures how unusual something was, not how much water fell.

13. **What does a score of 2.5 mean?**
    The band names (**Severe**: +2 to +3.5; above +3.5 is **Extreme**) and what they mean in plain words.

## Act 5: it stays honest

14. **Did climate change cause the 2024 Kathmandu floods?**
    It reports the record reading but says the index describes, it doesn't attribute causes.

15. **Will Delhi be hotter in 2030?**
    It explains the index doesn't forecast and shows the past trend instead.

## Stronger showcase prompts (events by name, drought, compound & neighbours)

Use these to show India/Nepal event lookup end to end and capabilities beyond heavy rainfall and heat trends:

- **What did the index record during Cyclone Biparjoy?** *(India)*
  Finds `Cyclone Biparjoy (2023)` (June 2023, GDACS) in **Kachchh** and **Devbhumi Dwarka**: Kachchh heavy rainfall
  **5.83 (Extreme, Highest of 36 years)** and sea level **2.48 (Severe, 2nd highest)**; Devbhumi Dwarka sea level
  **2.27 (Severe)** and strong wind **1.52 (Elevated)**.
- **What did the index record during the September 2024 floods in Bagmati?** *(Nepal)*
  Finds the BIPAD portal event with real impact counts (**28 deaths, 7 missing, 17 injured, 87 families affected,
  3.6M NPR damage**) and district-level heavy rainfall led by **Lalitpur (6.67)**, **Makawanpur (6.36)**, and
  **Bhaktapur (5.85)** — all **Highest of 35 years**.
- **Which districts in India had the worst drought in 2024?**
  Ranked district list led by **Bengaluru (Urban) 2.39, Bengaluru (Rural) 2.31, Mandya 2.01, Chikkaballapura 1.90, and
  Ramanagara 1.87** — ties directly to the 2024 Bengaluru water crisis.
- **Which districts had both extreme heat and drought above 1 in 2024?**
  Demonstrates multi-hazard filtering: returns **31 districts**, led by **Kannur** (heat **2.39**, drought **1.65**),
  **Kozhikode** (heat **2.38**, drought **1.54**), and **Saiha** (heat **2.35**, drought **1.12**).
- **Chennai vs Kolkata, 2015–2025**
  Shows coastal vs inland side by side: Chennai includes **sea level (1.19 average)** while Kolkata is inland (none),
  with **drought (+0.25 vs −0.11)** as the largest shared gap.
- **Was Wayanad worse than its neighbours for rainfall in July 2024?**
  Shows Wayanad **1.84 (3rd highest of 36 years)** next to **The Nilgiris (2.30)**, **Chamarajanagara (2.10)**,
  **Kodagu (2.04)**, **Mysuru (1.66)**, and **Kerala state (1.01)** — the regional Western Ghats footprint.
- **How was July 2026 in Mumbai?** *(or **Which Indian states had the most unusual extreme heat in 2025?**)*
  Shows the live 2026 data: Mumbai July 2026 hit **heavy rainfall 12.2 (Extreme)**, **extreme heat 4.0 (Extreme)**, and
  **strong wind 3.36 (Severe)** (all records). For 2025 state heat: **Sikkim (1.77), Arunachal Pradesh (1.65), Ladakh
  (1.36), Assam (1.35), Himachal Pradesh (1.33)**.

## Human-in-the-loop prompts (clarification, typos & steering)

The agent never guesses when a place name is ambiguous or misspelled. Instead, it stops with `ask_user`, shows
clickable buttons, and re-runs the exact same question once the visitor picks an option (while **"How this was
worked out"** below each answer lets a human inspect every tool call and number check):

- **How was 2024 for Bangalore?** *(prefix ambiguity — great flagship demo)*
  Pauses with two buttons: **Bengaluru (Urban)** vs **Bengaluru (Rural)** (Karnataka). Pick **Bengaluru (Urban)**
  to get overall **1.11 (Elevated, Highest of 35 years)** driven by **drought 2.39 (Severe, Highest of 35 years)**.
- **How was 2024 for Aurangabad?** *(same name + official rename)*
  Pauses with **Aurangabad (Bihar)** (`0.21`, 5th highest) vs **Chhatrapati Sambhaji Nagar (Maharashtra)** (`0.02`,
  13th highest). Shows both multi-state disambiguation and renamed-city aliases.
- **How was 2024 for Bijapur?** *(alias vs another state's district)*
  Pauses with **Vijayapura (Karnataka)** (**0.49, Highest of 35 years**) vs **Bijapur (Chhattisgarh)** (`0.15`).
- **How was 2024 for Garhwal?** *(partial / word match)*
  Pauses with **Tehri Garhwal** (**extreme heat 1.64, Highest of 35 years**) vs **Pauri Garhwal** (extreme heat
  **1.23, Highest of 35 years**) in Uttarakhand.
- **How was 2024 for Mumbay?** *(typo / fuzzy near-miss recovery)*
  Instead of hallucinating or failing, asks *"Did you mean one of these?"* with a **Mumbai (district, Maharashtra)**
  button; clicking it returns **2024 overall 0.97 (Highest of 35 years)** and **sea level 1.67**.
- **Interactive follow-up steering:** Start with **How was 2024 for Bangalore?** → click **Bengaluru (Urban)** →
  ask **"Compare it with Bengaluru Rural in 2024"** or **"Which month was driest?"** to show the human steering the
  next tool call across turns.

## Optional: local names and follow-ups

- **How was 2024 for Whitefield?** finds Bengaluru Urban district via Bharatlas and says so.
- Follow-up chain in one chat: **How was May 2021 in Mumbai?** → **What about Kachchh in May 2021?** → **In May
  2021, which of the two had the more unusual rainfall?** (Tauktae went on to hit Gujarat. Both set a May record:
  Mumbai **5.38**, Kachchh **4.58** — and sea level Mumbai **6.23**, Kachchh **5.32** — so Mumbai is the answer. Keep
  the month in each follow-up: smaller models lose it and answer for the latest year or the whole record instead.)
- **Which states had the most unusual heat in 2024?** shows a ranking of whole states (each state's own index: **Andaman
  & Nicobar 3.29, Kerala 2.12, Mizoram 1.99, Goa 1.98, Manipur 1.58**), not a list of districts.

## Avoid live (the index doesn't show them strongly at state/district monthly scale)

The index is a **monthly average over a whole district or state**, so short, very local or wind-only events can
look ordinary. Checked and weak:

| Event | What the index shows |
|---|---|
| Cyclone Fani, Puri, May 2019 | strong wind 0.17: near normal (heavy rainfall 1.96) |
| Chennai floods, Nov–Dec 2015 | heavy rainfall about 1.1: only moderate |
| Sikkim glacial-lake flood, Oct 2023 | heavy rainfall −0.19: the flood wasn't rain-driven |
| Assam floods, June 2022 | state heavy rainfall 1.02, overall −0.06 (below normal); *note:* `events.csv` finds `Floods in Assam (June 2022)` with district readings up to Baksa **1.99** |

If someone in the audience asks about one of these, it's a good honest answer: explain the monthly-average point above.
Also avoid very long multi-part questions; split them into a question and follow-ups.
