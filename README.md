# Oregon School District Data Dashboard

A static GitHub Pages site for school-based researchers at the University of Oregon P50 ACCESS Center. It joins community vulnerability (CDC/ATSDR Social Vulnerability Index) with Oregon Department of Education (ODE) report card data for every Oregon school district.

Created by the **ACCESS Center Methods Core**, University of Oregon, supported by grant number **P50 MH139449** (funding period 2025–2030). Questions or feedback about the dashboard: mhammon5@uoregon.edu.

**What users can do**

- Search by district, county or ID, filter by county, and sort any column.
- Choose indicator groups: enrollment and race/ethnicity, student groups (SWD, EL, poverty, homeless and more), chronic absenteeism, ELA/math/science proficiency, 9th grade on-track, graduation, mobility, discipline and SVI.
- Download the rows and columns on screen as CSV or tab-delimited TXT, or the full dataset.
- Open a one-page district profile with Oregon comparisons and differences.
- Download the scatter plot and the district profile as figures (PNG at print resolution, or vector SVG), with title, data years, sources and credit included.
- See ODE suppression as labelled codes (`supp.`, `<5%`, `>95%`, `n/a`) instead of blank cells, and optionally keep those codes and a citation header in downloads.
- Plot any two indicators against each other.
- Read a short "About these data" panel at the top of each tab (sources, years, methods and caveats for that view).
- Search and sort a data dictionary, with overviews of each source, citations and data years.

## Data sources

| Source | Level | Year used now | Refresh |
|---|---|---|---|
| ODE Fall Membership Report | District | 2025-26 | Annual (winter) |
| ODE Regular Attenders (chronic absenteeism, student-group counts) | District, state | 2025-26 | Annual (fall) |
| ODE Statewide Assessment (OSAS) ELA, math, science | District, state | 2025-26 | Annual (fall) |
| ODE 9th Grade On-Track | District | 2025-26 | Annual (fall) |
| ODE Cohort Graduation Rate | District, state | 2024-25 | Annual (winter) |
| ODE Student Mobility | District | 2025-26 | Annual (fall) |
| ODE Discipline Media File | District | 2024-25 | Annual |
| CDC/ATSDR SVI, Oregon tract and county files | Tract to district | 2022 | Every 2 years |
| Census 2020 block assignment files and PL 94-171 block population | Crosswalk | 2020 | Once per decade |
| NCES Common Core of Data LEA directory | ID crosswalk | 2024-25 | As needed |

The full variable list and dataset overviews are in the site's **Data dictionary** tab and in [`scripts/dictionary.py`](scripts/dictionary.py).

## How SVI is linked to districts

SVI is published for census tracts. `scripts/build_crosswalk.py` assigns every 2020 Census block to its unified, elementary or secondary school district (Census block assignment files), sums block population to tract-by-district pieces, and weights each tract by its population share inside the district. District SVI values are population-weighted means of Oregon tract percentile ranks. NCES LEA IDs link Census districts to ODE district IDs. ESDs and state programs have no boundary and no SVI values.

## Repository layout

```
docs/                     GitHub Pages site (index.html, assets/, data/)
docs/data/                Built data: districts.json, oregon_districts.csv, oregon_districts_suppression.csv, dictionary.json, metadata.json
scripts/sources.py        Finds the newest file for each source and downloads it
scripts/build_dataset.py  Builds the district table, dictionary and metadata
scripts/dictionary.py     Dataset overviews and variable definitions (edit here)
scripts/build_crosswalk.py  One-time tract-to-district crosswalk (2020 geography)
data/reference/           Committed crosswalks used by the build
.github/workflows/update-data.yml  Weekly automatic refresh
```

## Rebuild locally

```bash
pip install -r requirements.txt
python scripts/build_dataset.py          # downloads the newest files, writes docs/data/
python -m http.server -d docs 8000       # preview at http://localhost:8000
```

Run `python scripts/build_crosswalk.py` only when Census releases new school district geography (after the 2030 Census) or to rebuild the committed crosswalk.

## Automatic updates

`.github/workflows/update-data.yml` runs every Monday and can be started by hand from the **Actions** tab (Update data > Run workflow). It scans ODE's data pages for the newest file in each series, probes for newer years, checks for a new SVI release, rebuilds, and commits `docs/data/` only when the data changed. GitHub Pages then republishes the site.

If ODE renames a file or changes a spreadsheet's layout, the build stops with an error instead of publishing bad data. The site keeps the last good data and GitHub emails the repository owner about the failed run. The fix is usually a one-line change to a pattern in `scripts/sources.py` or a column name in `scripts/build_dataset.py`.

## Setup on GitHub (one time)

1. Settings > Pages > Build and deployment: **Deploy from a branch**, branch `main`, folder `/docs`.
2. Settings > Actions > General > Workflow permissions: **Read and write permissions** (lets the refresh job commit data).
3. Free GitHub accounts can publish Pages only from public repositories.

## Accessibility

The site targets WCAG 2.2 AA and is checked with axe-core in light, dark and high-contrast modes and at 150% text size. It has:

- Text size, contrast (standard or high) and theme (light, dark or match device) controls, remembered per browser. All sizes are in rem, so browser zoom and text settings also work, and the layout reflows to a single column at 320 px width (400% zoom).
- Keyboard support throughout: tabs use arrow keys, Home and End; sortable headers are buttons that report their sort state to screen readers; a skip link goes to the main content.
- Charts that do not rely on color: the highlighted district is a labelled diamond, Oregon reference lines are dashed and labelled, the profile bars use a tick for Oregon, and every chart has a table and a CSV download. The two chart colors are from a colorblind-validated palette.
- Suppressed values are shown as text codes with full explanations for screen readers.
- Print styles for profiles and tables, and support for Windows high-contrast (forced colors) mode.

## Caveats

- ODE suppresses small groups (fewer than 10 students) and rates above 95% or below 5%. These cells are blank.
- Student-group shares come from ODE's attendance file (students enrolled at least 10 days) and can differ slightly from At-a-Glance profiles.
- Indicator years differ by source; each column's year is in the dictionary and the download's metadata.
- District SVI describes residents of the district's area, not enrolled students.
