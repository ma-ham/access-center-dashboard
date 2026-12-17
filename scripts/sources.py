"""Find and download the newest release of every source file.

ODE posts each year's files on a few index pages with predictable file names
that include the school year. We read those pages, pick the newest year for
each file family, and fall back to probing predictable URLs if a page moves.
CDC/ATSDR SVI is probed by release year (released every two years).
"""
from __future__ import annotations

import datetime as dt
import json
import re
from dataclasses import dataclass, asdict
from pathlib import Path
from urllib.parse import unquote, urljoin

import requests

ODE = "https://www.oregon.gov"
UA = {"User-Agent": "access-center-dashboard data build (research use)"}
INDEX_PAGES = [
    # ODE data transparency page: lists most report-card media files
    "https://www.oregon.gov/ode/transparency/pages/default.aspx",
    "https://www.oregon.gov/ode/educator-resources/assessment/Pages/Assessment-Group-Reports.aspx",
    "https://www.oregon.gov/ode/reports-and-data/students/Pages/Cohort-Graduation-Rate.aspx",
    "https://www.oregon.gov/ode/reports-and-data/students/Pages/Student-Enrollment-Reports.aspx",
]


@dataclass
class Source:
    key: str
    url: str
    school_year: str  # e.g. "2025-26"
    path: str = ""


def _sy(start: int) -> str:
    return f"{start}-{str(start + 1)[2:]}"


# key -> (regex on the link path, function(match) -> start year of school year)
PATTERNS = {
    "enrollment": (r"fallmembershipreport_(20\d\d)(20\d\d)\.xlsx$", lambda m: int(m[1])),
    "attendance": (r"regularattenders_report_(\d\d)(\d\d)\.xlsx$", lambda m: 2000 + int(m[1])),
    "ela": (r"TestResults(\d\d)\d\d/pagr_Districts_ELA_\d{4}\.xlsx$", lambda m: 2000 + int(m[1])),
    "math": (r"TestResults(\d\d)\d\d/pagr_Districts_MATH_\d{4}\.xlsx$", lambda m: 2000 + int(m[1])),
    "science": (r"TestResults(\d\d)\d\d/pagr_Districts_SCIENCE_\d{4}\.xlsx$", lambda m: 2000 + int(m[1])),
    "ela_state": (r"TestResults(\d\d)\d\d/pagr_State_ELA_\d{4}\.xlsx$", lambda m: 2000 + int(m[1])),
    "math_state": (r"TestResults(\d\d)\d\d/pagr_State_MATH_\d{4}\.xlsx$", lambda m: 2000 + int(m[1])),
    "science_state": (r"TestResults(\d\d)\d\d/pagr_State_SCIENCE_\d{4}\.xlsx$", lambda m: 2000 + int(m[1])),
    "graduation": (r"cohortmediafile(20\d\d)-(20\d\d)\.xlsx$", lambda m: int(m[1])),
    "ontrack9": (r"NinthGradeOnTrack_(20\d\d)(20\d\d)_AllStudents\.xlsx$", lambda m: int(m[1])),
    "mobility": (r"StudentMobility_SchoolandDistrict_(\d\d)(\d\d)\.xlsx$", lambda m: 2000 + int(m[1])),
    "discipline": (r"(20\d\d)-(20\d\d)DisciplineMediaFile\.xlsx$", lambda m: int(m[1])),
}

def _pagr(y: int, name: str) -> str:
    yy = f"{y % 100:02d}{(y + 1) % 100:02d}"
    return f"{ODE}/ode/educator-resources/assessment/Documents/TestResults{yy}/pagr_{name}_{yy}.xlsx"


# Fallback URL templates (start year y) used if no link is found on the index pages
FALLBACK = {
    "enrollment": lambda y: f"{ODE}/ode/reports-and-data/students/Documents/fallmembershipreport_{y}{y+1}.xlsx",
    "attendance": lambda y: f"{ODE}/ode/reports-and-data/students/Documents/regularattenders_report_{y%100:02d}{(y+1)%100:02d}.xlsx",
    "ela": lambda y: _pagr(y, "Districts_ELA"),
    "math": lambda y: _pagr(y, "Districts_MATH"),
    "science": lambda y: _pagr(y, "Districts_SCIENCE"),
    "ela_state": lambda y: _pagr(y, "State_ELA"),
    "math_state": lambda y: _pagr(y, "State_MATH"),
    "science_state": lambda y: _pagr(y, "State_SCIENCE"),
    "graduation": lambda y: f"{ODE}/ode/reports-and-data/students/Documents/cohortmediafile{y}-{y+1}.xlsx",
    "ontrack9": lambda y: f"{ODE}/ode/schools-and-districts/reportcards/reportcards/Documents/NinthGradeOnTrack_{y}{y+1}_AllStudents.xlsx",
    "mobility": lambda y: f"{ODE}/ode/schools-and-districts/reportcards/reportcards/Documents/StudentMobility_SchoolandDistrict_{y%100:02d}{(y+1)%100:02d}.xlsx",
    "discipline": lambda y: f"{ODE}/ode/students-and-family/healthsafety/Documents/DisciplineRestraintSeclusion/{y}-{y+1}DisciplineMediaFile.xlsx",
}

SVI_TRACT = "https://svi.cdc.gov/Documents/Data/{year}/csv/states/Oregon.csv"
SVI_COUNTY = "https://svi.cdc.gov/Documents/Data/{year}/csv/states_counties/Oregon_county.csv"


def _links() -> list[str]:
    links = []
    for page in INDEX_PAGES:
        try:
            html = requests.get(page, headers=UA, timeout=60).text
        except requests.RequestException:
            continue
        for href in re.findall(r'href="([^"]+)"', html):
            links.append(urljoin(ODE, unquote(href.replace("&#58;", ":"))))
    return links


def _exists(url: str) -> bool:
    try:
        r = requests.head(url, headers=UA, timeout=60, allow_redirects=True)
        return r.status_code == 200 and "html" not in r.headers.get("content-type", "")
    except requests.RequestException:
        return False


def discover() -> list[Source]:
    links = _links()
    this_year = dt.date.today().year
    found: list[Source] = []
    for key, (pat, year_of) in PATTERNS.items():
        best = None
        for link in links:
            m = re.search(pat, link, flags=re.I)
            if m and (best is None or year_of(m) > best[0]):
                best = (year_of(m), link)
        # Also probe one or two years past the newest link, in case a page lags
        start = best[0] + 1 if best else this_year
        for y in range(this_year, start - 1, -1):
            if _exists(FALLBACK[key](y)):
                best = (y, FALLBACK[key](y))
                break
        if best is None:
            for y in range(this_year, this_year - 4, -1):
                if _exists(FALLBACK[key](y)):
                    best = (y, FALLBACK[key](y))
                    break
        if best is None:
            raise SystemExit(f"No source file found for {key}")
        found.append(Source(key, best[1], _sy(best[0])))

    for year in range(this_year, 2019, -1):
        if _exists(SVI_TRACT.format(year=year)):
            found.append(Source("svi_tract", SVI_TRACT.format(year=year), str(year)))
            found.append(Source("svi_county", SVI_COUNTY.format(year=year), str(year)))
            break
    else:
        raise SystemExit("No SVI release found")
    return found


def download(sources: list[Source], raw_dir: Path) -> list[Source]:
    raw_dir.mkdir(parents=True, exist_ok=True)
    for s in sources:
        dest = raw_dir / f"{s.key}{Path(s.url).suffix}"
        r = requests.get(s.url, headers=UA, timeout=300)
        r.raise_for_status()
        dest.write_bytes(r.content)
        s.path = str(dest)
        print(f"  {s.key:12s} {s.school_year:8s} {s.url}")
    return sources


if __name__ == "__main__":
    srcs = discover()
    print(json.dumps([asdict(s) for s in srcs], indent=2))
