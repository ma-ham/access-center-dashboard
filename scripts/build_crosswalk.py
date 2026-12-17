"""Build the census tract -> school district population crosswalk for Oregon.

Run once per decade (2020 Census geography). The output is committed to the
repo so the scheduled data refresh does not need to re-download Census files.

Method
------
1. Census 2020 Block Assignment Files (BAF) give the unified (SDUNI),
   elementary (SDELM) and secondary (SDSEC) school district of every block.
2. The 2020 Redistricting (PL 94-171) file gives the total population (P1_001N)
   of every block.
3. Blocks are summed to (tract, district) pairs. Each pair's weight is the
   share of the district's 2020 population living in that tract.

Census school district codes are 5 digits; "41" + code is the NCES LEAID.
The NCES Common Core of Data (CCD) LEA directory links LEAID to the Oregon
Department of Education (ODE) district institution ID (the numeric part of
ST_LEAID).

Usage:
    python scripts/build_crosswalk.py --workdir /tmp/xwalk
Outputs:
    data/reference/tract_district_crosswalk.csv
    data/reference/district_id_crosswalk.csv
"""
from __future__ import annotations

import argparse
import glob
import io
import zipfile
from pathlib import Path

import pandas as pd
import requests

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "data" / "reference"

BAF_URL = "https://www2.census.gov/geo/docs/maps-data/data/baf2020/BlockAssign_ST41_OR.zip"
PL_URL = ("https://www2.census.gov/programs-surveys/decennial/2020/data/"
          "01-Redistricting_File--PL_94-171/Oregon/or2020.pl.zip")
# NCES CCD LEA directory files, newest first. The first that downloads is used.
CCD_URLS = [
    "https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip",
    "https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2324_w_1a_073124.zip",
]
UA = {"User-Agent": "access-center-dashboard data build (research use)"}


def fetch_zip(url: str, dest: Path) -> Path:
    dest.mkdir(parents=True, exist_ok=True)
    r = requests.get(url, headers=UA, timeout=300)
    r.raise_for_status()
    zipfile.ZipFile(io.BytesIO(r.content)).extractall(dest)
    return dest


def block_population(pl_dir: Path) -> pd.DataFrame:
    geo_cols = {2: "SUMLEV", 7: "LOGRECNO", 9: "GEOID"}
    geo = pd.read_csv(glob.glob(str(pl_dir / "*geo2020.pl"))[0], sep="|", header=None,
                      usecols=list(geo_cols), dtype=str, encoding="latin1").rename(columns=geo_cols)
    geo = geo[geo.SUMLEV == "750"]
    f1 = pd.read_csv(glob.glob(str(pl_dir / "*000012020.pl"))[0], sep="|", header=None,
                     usecols=[4, 5], dtype={4: str, 5: int}).rename(columns={4: "LOGRECNO", 5: "pop2020"})
    out = geo.merge(f1, on="LOGRECNO")
    return out[["GEOID", "pop2020"]].rename(columns={"GEOID": "BLOCKID"})


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--workdir", default="/tmp/xwalk")
    args = ap.parse_args()
    work = Path(args.workdir)

    baf = fetch_zip(BAF_URL, work / "baf")
    pl = fetch_zip(PL_URL, work / "pl")
    pop = block_population(pl)

    pieces = []
    for kind in ("SDUNI", "SDELM", "SDSEC"):
        f = glob.glob(str(baf / f"*_{kind}.txt"))[0]
        b = pd.read_csv(f, sep="|", dtype=str).dropna(subset=["DISTRICT"])
        b = b[~b.DISTRICT.str.fullmatch(r"9+")]
        b["NCES_LEAID"] = "41" + b.DISTRICT
        b["sd_type"] = kind
        pieces.append(b[["BLOCKID", "NCES_LEAID", "sd_type"]])
    blocks = pd.concat(pieces).merge(pop, on="BLOCKID", how="left")
    blocks["TRACT_FIPS"] = blocks.BLOCKID.str[:11]

    xw = (blocks.groupby(["NCES_LEAID", "sd_type", "TRACT_FIPS"], as_index=False)["pop2020"].sum())
    xw = xw[xw.pop2020 > 0]
    xw["district_pop2020"] = xw.groupby("NCES_LEAID")["pop2020"].transform("sum")
    xw["weight"] = xw.pop2020 / xw.district_pop2020
    REF.mkdir(parents=True, exist_ok=True)
    xw.to_csv(REF / "tract_district_crosswalk.csv", index=False)

    # NCES LEAID <-> ODE district institution ID
    ccd = None
    for url in CCD_URLS:
        try:
            d = fetch_zip(url, work / "ccd")
            ccd = pd.read_csv(glob.glob(str(d / "*.csv"))[0], dtype=str, encoding="latin1")
            ccd_year = ccd.SCHOOL_YEAR.iloc[0]
            break
        except Exception:  # try the next file
            continue
    if ccd is None:
        raise SystemExit("Could not download an NCES CCD LEA directory file")
    ccd = ccd[ccd.ST == "OR"]
    ids = pd.DataFrame({
        "NCES_LEAID": ccd.LEAID,
        "ODE_DISTRICT_ID": ccd.ST_LEAID.str.replace("OR-", "", regex=False).str.lstrip("0"),
        "NCES_LEA_NAME": ccd.LEA_NAME,
        "NCES_LEA_TYPE": ccd.LEA_TYPE_TEXT,
        "CCD_SCHOOL_YEAR": ccd_year,
    })
    ids.to_csv(REF / "district_id_crosswalk.csv", index=False)
    print(f"tract-district pairs: {len(xw)}; districts: {xw.NCES_LEAID.nunique()}; "
          f"CCD LEAs: {len(ids)}")


if __name__ == "__main__":
    main()
