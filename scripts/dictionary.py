"""Dataset overviews and the data dictionary. The site's Data dictionary and
About the data pages are generated from this file, so edit definitions here."""

DATASETS = {
    "ids": {
        "title": "District identifiers",
        "publisher": "Oregon Department of Education (ODE); NCES Common Core of Data",
        "year": "ODE current year; NCES CCD 2024-25",
        "url": "https://nces.ed.gov/ccd/",
        "overview": "Names, ODE institution IDs, county and NCES LEA IDs. The ODE district ID "
                    "is the key that links every ODE file. The NCES LEA ID links districts to "
                    "Census and federal data (for example SVI via Census school district boundaries).",
    },
    "enrollment": {
        "title": "ODE Fall Membership Report",
        "publisher": "Oregon Department of Education",
        "year_key": "enrollment",
        "url": "https://www.oregon.gov/ode/reports-and-data/students/Pages/Student-Enrollment-Reports.aspx",
        "overview": "Official count of K-12 students enrolled on October 1 of the school year, by "
                    "district, race/ethnicity and grade. Use it for district size and racial/ethnic "
                    "composition. Counts are headcounts, not full-time equivalents.",
        "cite": "Oregon Department of Education. Fall Membership Report, {year}. Salem, OR.",
    },
    "attendance": {
        "title": "ODE Regular Attenders / Chronic Absenteeism Report",
        "publisher": "Oregon Department of Education",
        "year_key": "attendance",
        "url": "https://www.oregon.gov/ode/reports-and-data/students/Pages/Attendance-and-Absenteeism.aspx",
        "overview": "Share of students who attended more than 90% of their enrolled days (regular "
                    "attenders) or missed 10% or more (chronically absent). Students enrolled at least "
                    "10 days are counted. Reported by student group. The dashboard also uses this file's "
                    "student-group counts to describe each district's population (for example the share "
                    "of students with disabilities), because ODE reports these groups here in one place.",
        "cite": "Oregon Department of Education. Regular Attenders Report, {year}. Salem, OR.",
    },
    "assessment": {
        "title": "ODE Statewide Assessment Results (OSAS)",
        "publisher": "Oregon Department of Education",
        "year_key": "ela",
        "url": "https://www.oregon.gov/ode/educator-resources/assessment/Pages/Assessment-Group-Reports.aspx",
        "overview": "Results of the Oregon Statewide Assessment System: Smarter Balanced English "
                    "language arts and mathematics (grades 3-8 and 11) and the Oregon science test "
                    "(grades 5, 8 and 11). Percent proficient is the share of tested students scoring "
                    "at Level 3 or 4. Includes the Oregon Extended Assessment for students with the most "
                    "significant cognitive disabilities.",
        "cite": "Oregon Department of Education. Statewide Assessment Results by District, {year}. Salem, OR.",
    },
    "ontrack9": {
        "title": "ODE 9th Grade On-Track",
        "publisher": "Oregon Department of Education",
        "year_key": "ontrack9",
        "url": "https://www.oregon.gov/ode/schools-and-districts/reportcards/Pages/default.aspx",
        "overview": "Share of first-time 9th graders who earned at least 25% of the credits needed "
                    "to graduate by the end of 9th grade. A strong early predictor of graduation.",
        "cite": "Oregon Department of Education. 9th Grade On-Track, {year}. Salem, OR.",
    },
    "graduation": {
        "title": "ODE Cohort Graduation Rate Media File",
        "publisher": "Oregon Department of Education",
        "year_key": "graduation",
        "url": "https://www.oregon.gov/ode/reports-and-data/students/Pages/Cohort-Graduation-Rate.aspx",
        "overview": "Four-year adjusted cohort graduation rate (regular, modified and some other "
                    "diplomas) and five-year completion rate for students who entered high school "
                    "together. Released about one year after the cohort's expected graduation, so it "
                    "lags the other ODE measures by a year.",
        "cite": "Oregon Department of Education. Cohort Graduation Rate Media File, {year}. Salem, OR.",
    },
    "mobility": {
        "title": "ODE Student Mobility",
        "publisher": "Oregon Department of Education",
        "year_key": "mobility",
        "url": "https://www.oregon.gov/ode/schools-and-districts/reportcards/Pages/default.aspx",
        "overview": "Share of students who entered or left the district during the school year. High "
                    "mobility affects intervention dosage, attrition and outcome measurement.",
        "cite": "Oregon Department of Education. Student Mobility, {year}. Salem, OR.",
    },
    "discipline": {
        "title": "ODE Discipline Media File",
        "publisher": "Oregon Department of Education",
        "year_key": "discipline",
        "url": "https://www.oregon.gov/ode/students-and-family/healthsafety/Pages/default.aspx",
        "overview": "Unduplicated counts of students who received an out-of-school suspension, "
                    "in-school suspension or expulsion. Published a year after the school year ends. "
                    "Rates on this dashboard divide by the same year's fall enrollment.",
        "cite": "Oregon Department of Education. Discipline Media File, {year}. Salem, OR.",
    },
    "svi": {
        "title": "CDC/ATSDR Social Vulnerability Index (SVI)",
        "publisher": "Centers for Disease Control and Prevention / Agency for Toxic Substances and Disease Registry",
        "year_key": "svi_tract",
        "url": "https://www.atsdr.cdc.gov/place-health/php/svi/index.html",
        "overview": "Ranks every census tract on 16 social factors from the American Community Survey "
                    "(2018-2022 5-year estimates for SVI 2022), grouped into four themes: "
                    "socioeconomic status, household characteristics, racial and ethnic minority status "
                    "(with limited English), and housing type and transportation. This dashboard uses the "
                    "Oregon-specific file, which ranks tracts against other Oregon tracts (0 = least, "
                    "1 = most vulnerable). Tract values are linked to school districts using 2020 Census "
                    "school district boundaries, weighted by each tract's 2020 population inside the "
                    "district. District SVI values are therefore population-weighted averages of tract "
                    "percentile ranks, not percentile ranks themselves.",
        "cite": "Centers for Disease Control and Prevention/Agency for Toxic Substances and Disease "
                "Registry/Geospatial Research, Analysis, and Services Program. CDC/ATSDR Social "
                "Vulnerability Index {year} Database Oregon.",
    },
}


def V(name, label, dataset, domain, unit, description, notes=""):
    return {"name": name, "label": label, "dataset": dataset, "domain": domain,
            "unit": unit, "description": description, "notes": notes}


ODE_SUP = "Blank when ODE suppressed the value to protect privacy (fewer than 10 students, or above 95% / below 5%)."

VARIABLES = [
    V("district_id", "ODE district ID", "ids", "Identifiers", "ID", "ODE district institution ID. 'OR' marks the statewide row."),
    V("district_name", "District", "ids", "Identifiers", "text", "District name as reported by ODE."),
    V("county", "County", "enrollment", "Identifiers", "text", "County of the district's main office (ODE)."),
    V("NCES_LEAID", "NCES LEA ID", "ids", "Identifiers", "ID", "7-digit NCES Local Education Agency ID, for linking to federal and Census data."),
    V("sd_type", "District type (Census)", "svi", "Identifiers", "text", "Census school district type: unified (K-12), elementary, or secondary (union high). Elementary and union high districts overlap."),

    V("enroll_total", "Enrollment", "enrollment", "Enrollment & demographics", "students", "K-12 students enrolled on October 1 (current year)."),
    V("enroll_prior", "Enrollment, prior year", "enrollment", "Enrollment & demographics", "students", "K-12 students enrolled on October 1 of the prior school year."),
    V("pct_aian", "% American Indian/Alaska Native", "enrollment", "Enrollment & demographics", "%", "Share of enrolled students."),
    V("pct_asian", "% Asian", "enrollment", "Enrollment & demographics", "%", "Share of enrolled students."),
    V("pct_nhpi", "% Native Hawaiian/Pacific Islander", "enrollment", "Enrollment & demographics", "%", "Share of enrolled students."),
    V("pct_black", "% Black/African American", "enrollment", "Enrollment & demographics", "%", "Share of enrolled students."),
    V("pct_hispanic", "% Hispanic/Latino", "enrollment", "Enrollment & demographics", "%", "Share of enrolled students."),
    V("pct_white", "% White", "enrollment", "Enrollment & demographics", "%", "Share of enrolled students."),
    V("pct_multi", "% Multi-racial", "enrollment", "Enrollment & demographics", "%", "Share of enrolled students."),
    V("pct_students_of_color", "% Students of color", "enrollment", "Enrollment & demographics", "%", "100 minus % White."),

    V("attend_n_students", "Students in attendance measure", "attendance", "Student groups", "students", "Students enrolled at least 10 days (all grades). Denominator for the student-group shares below."),
    V("pct_swd", "% Students with disabilities", "attendance", "Student groups", "%", "Students on an IEP, as a share of students in the attendance measure.", "Proxy for special education share; ODE's Fall Membership file does not report it."),
    V("pct_el", "% English learners", "attendance", "Student groups", "%", "Students currently identified as English learners."),
    V("pct_ever_el", "% Ever English learners", "attendance", "Student groups", "%", "Current and former English learners."),
    V("pct_poverty", "% Students experiencing poverty", "attendance", "Student groups", "%", "ODE's economically disadvantaged measure (direct certification, e.g. SNAP/TANF, homeless, foster, migrant)."),
    V("pct_homeless", "% Students experiencing homelessness", "attendance", "Student groups", "%", "McKinney-Vento eligible students."),
    V("pct_migrant", "% Migrant students", "attendance", "Student groups", "%", "Students in the Migrant Education Program."),
    V("pct_foster", "% Students in foster care", "attendance", "Student groups", "%", "Students in foster care during the year."),
    V("pct_tag", "% Talented and gifted", "attendance", "Student groups", "%", "Students identified as talented and gifted."),
    V("pct_recent_arrivers", "% Recent arrivers", "attendance", "Student groups", "%", "Students recently arrived in the U.S."),
    V("pct_military", "% Military-connected", "attendance", "Student groups", "%", "Students with a parent in the armed forces."),

    V("chronic_abs_all", "Chronic absenteeism: all", "attendance", "Attendance", "%", "Percent of students missing 10% or more of enrolled days.", ODE_SUP),
    V("chronic_abs_swd", "Chronic absenteeism: SWD", "attendance", "Attendance", "%", "Students with disabilities.", ODE_SUP),
    V("chronic_abs_el", "Chronic absenteeism: EL", "attendance", "Attendance", "%", "English learners.", ODE_SUP),
    V("chronic_abs_poverty", "Chronic absenteeism: poverty", "attendance", "Attendance", "%", "Students experiencing poverty.", ODE_SUP),
    V("chronic_abs_homeless", "Chronic absenteeism: homeless", "attendance", "Attendance", "%", "Students experiencing homelessness.", ODE_SUP),
    V("chronic_abs_focal", "Chronic absenteeism: combined focal group", "attendance", "Attendance", "%", "ODE's combined focal group: students in at least one historically underserved group (e.g., SWD, EL, poverty, underserved race/ethnicity).", ODE_SUP),
    V("chronic_abs_aian", "Chronic absenteeism: AI/AN", "attendance", "Attendance", "%", "American Indian/Alaska Native students.", ODE_SUP),
    V("chronic_abs_black", "Chronic absenteeism: Black", "attendance", "Attendance", "%", "Black/African American students.", ODE_SUP),
    V("chronic_abs_hispanic", "Chronic absenteeism: Hispanic/Latino", "attendance", "Attendance", "%", "Hispanic/Latino students.", ODE_SUP),
    V("chronic_abs_white", "Chronic absenteeism: White", "attendance", "Attendance", "%", "White students.", ODE_SUP),

    V("ela_prof_all", "ELA proficient: all", "assessment", "Academic achievement", "%", "Percent of tested students at Level 3 or 4 in English language arts, grades 3-8 and 11.", ODE_SUP),
    V("ela_prof_swd", "ELA proficient: SWD", "assessment", "Academic achievement", "%", "Students with disabilities.", ODE_SUP),
    V("ela_prof_el", "ELA proficient: EL", "assessment", "Academic achievement", "%", "English learners.", ODE_SUP),
    V("ela_prof_poverty", "ELA proficient: poverty", "assessment", "Academic achievement", "%", "Students experiencing poverty.", ODE_SUP),
    V("ela_prof_focal", "ELA proficient: combined focal group", "assessment", "Academic achievement", "%", "ODE combined focal group.", ODE_SUP),
    V("ela_prof_g3", "ELA proficient: grade 3", "assessment", "Academic achievement", "%", "All grade 3 students. An early literacy benchmark.", ODE_SUP),
    V("ela_participation", "ELA participation rate", "assessment", "Academic achievement", "%", "Share of eligible students who tested. Low participation limits how well proficiency represents the district.", ODE_SUP),
    V("math_prof_all", "Math proficient: all", "assessment", "Academic achievement", "%", "Percent of tested students at Level 3 or 4 in mathematics, grades 3-8 and 11.", ODE_SUP),
    V("math_prof_swd", "Math proficient: SWD", "assessment", "Academic achievement", "%", "Students with disabilities.", ODE_SUP),
    V("math_prof_el", "Math proficient: EL", "assessment", "Academic achievement", "%", "English learners.", ODE_SUP),
    V("math_prof_poverty", "Math proficient: poverty", "assessment", "Academic achievement", "%", "Students experiencing poverty.", ODE_SUP),
    V("math_prof_focal", "Math proficient: combined focal group", "assessment", "Academic achievement", "%", "ODE combined focal group.", ODE_SUP),
    V("math_prof_g8", "Math proficient: grade 8", "assessment", "Academic achievement", "%", "All grade 8 students.", ODE_SUP),
    V("math_participation", "Math participation rate", "assessment", "Academic achievement", "%", "Share of eligible students who tested.", ODE_SUP),
    V("sci_prof_all", "Science proficient: all", "assessment", "Academic achievement", "%", "Percent proficient in science, grades 5, 8 and 11.", ODE_SUP),
    V("sci_prof_swd", "Science proficient: SWD", "assessment", "Academic achievement", "%", "Students with disabilities.", ODE_SUP),
    V("sci_prof_el", "Science proficient: EL", "assessment", "Academic achievement", "%", "English learners.", ODE_SUP),
    V("sci_prof_poverty", "Science proficient: poverty", "assessment", "Academic achievement", "%", "Students experiencing poverty.", ODE_SUP),
    V("sci_prof_focal", "Science proficient: combined focal group", "assessment", "Academic achievement", "%", "ODE combined focal group.", ODE_SUP),
    V("sci_participation", "Science participation rate", "assessment", "Academic achievement", "%", "Share of eligible students who tested.", ODE_SUP),

    V("ontrack9_all", "9th grade on-track: all", "ontrack9", "Progress & graduation", "%", "First-time 9th graders who earned at least 25% of graduation credits.", ODE_SUP),
    V("ontrack9_swd", "9th grade on-track: SWD", "ontrack9", "Progress & graduation", "%", "Students with disabilities.", ODE_SUP),
    V("ontrack9_poverty", "9th grade on-track: poverty", "ontrack9", "Progress & graduation", "%", "Students experiencing poverty.", ODE_SUP),
    V("grad4_all", "4-year graduation: all", "graduation", "Progress & graduation", "%", "Four-year adjusted cohort graduation rate.", ODE_SUP),
    V("grad4_swd", "4-year graduation: SWD", "graduation", "Progress & graduation", "%", "Students with disabilities.", ODE_SUP),
    V("grad4_el", "4-year graduation: EL", "graduation", "Progress & graduation", "%", "Students who were English learners at any time in high school.", ODE_SUP),
    V("grad4_poverty", "4-year graduation: poverty", "graduation", "Progress & graduation", "%", "Students experiencing poverty.", ODE_SUP),
    V("grad4_focal", "4-year graduation: combined focal group", "graduation", "Progress & graduation", "%", "ODE combined focal group.", ODE_SUP),
    V("complete5_all", "5-year completion: all", "graduation", "Progress & graduation", "%", "Five-year cohort completer rate (diplomas plus GED, extended diploma and adult high school diploma).", ODE_SUP),

    V("pct_mobile", "% Mobile students", "mobility", "School climate & stability", "%", "Students who entered or left the district during the school year.", ODE_SUP),
    V("disc_oss_n", "Students with out-of-school suspension", "discipline", "School climate & stability", "students", "Unduplicated students with at least one out-of-school suspension.", "Blank when ODE suppressed a small count."),
    V("disc_iss_n", "Students with in-school suspension", "discipline", "School climate & stability", "students", "Unduplicated students with at least one in-school suspension.", "Blank when ODE suppressed a small count."),
    V("disc_expulsion_n", "Students expelled", "discipline", "School climate & stability", "students", "Unduplicated students expelled.", "Blank when ODE suppressed a small count."),
    V("disc_oss_per100", "Out-of-school suspensions per 100 students", "discipline", "School climate & stability", "per 100", "Students with an out-of-school suspension per 100 enrolled students (same school year's fall enrollment)."),

    V("svi_overall", "SVI overall (district)", "svi", "Community context (SVI)", "0-1", "Population-weighted mean of tract overall SVI percentile ranks (RPL_THEMES). Higher = more vulnerable.", "Ranks are within Oregon."),
    V("svi_district_rank_pct", "SVI rank among districts", "svi", "Community context (SVI)", "percentile", "Percentile rank of the district's overall SVI among Oregon school districts (100 = most vulnerable)."),
    V("svi_pct_pop_high", "% population in high-SVI tracts", "svi", "Community context (SVI)", "%", "Share of the district's 2020 population living in tracts with overall SVI at or above 0.75."),
    V("svi_theme1_ses", "SVI theme 1: socioeconomic status", "svi", "Community context (SVI)", "0-1", "Poverty (150% FPL), unemployment, housing cost burden, no high school diploma, no health insurance."),
    V("svi_theme2_household", "SVI theme 2: household characteristics", "svi", "Community context (SVI)", "0-1", "Age 65+, age 17 and younger, civilians with a disability, single-parent households, limited English."),
    V("svi_theme3_minority_lang", "SVI theme 3: racial & ethnic minority status", "svi", "Community context (SVI)", "0-1", "Share of residents who are racial or ethnic minorities."),
    V("svi_theme4_housing_transport", "SVI theme 4: housing type & transportation", "svi", "Community context (SVI)", "0-1", "Multi-unit housing, mobile homes, crowding, no vehicle, group quarters."),
    V("svi_county_overall", "SVI overall (county)", "svi", "Community context (SVI)", "0-1", "County overall SVI from the Oregon county file (counties ranked within Oregon)."),
    V("svi_ep_pov150", "% below 150% poverty", "svi", "Community context (SVI)", "%", "Residents with income below 150% of the federal poverty level (ACS estimate, population-weighted)."),
    V("svi_ep_unemp", "% unemployed", "svi", "Community context (SVI)", "%", "Civilian labor force unemployed."),
    V("svi_ep_hburd", "% housing cost burdened", "svi", "Community context (SVI)", "%", "Households earning under $75,000 spending 30%+ of income on housing."),
    V("svi_ep_nohsdp", "% no high school diploma", "svi", "Community context (SVI)", "%", "Adults 25+ without a high school diploma."),
    V("svi_ep_uninsur", "% uninsured", "svi", "Community context (SVI)", "%", "Civilian noninstitutionalized residents with no health insurance."),
    V("svi_ep_age17", "% age 17 and younger", "svi", "Community context (SVI)", "%", "Residents aged 17 and younger."),
    V("svi_ep_disabl", "% with a disability", "svi", "Community context (SVI)", "%", "Civilian noninstitutionalized residents with a disability."),
    V("svi_ep_sngpnt", "% single-parent households", "svi", "Community context (SVI)", "%", "Single-parent households with children under 18."),
    V("svi_ep_limeng", "% limited English", "svi", "Community context (SVI)", "%", "Residents 5+ who speak English 'less than well'."),
    V("svi_ep_minrty", "% racial/ethnic minority", "svi", "Community context (SVI)", "%", "All residents except non-Hispanic White."),
    V("svi_ep_munit", "% multi-unit housing", "svi", "Community context (SVI)", "%", "Housing in structures with 10+ units."),
    V("svi_ep_mobile", "% mobile homes", "svi", "Community context (SVI)", "%", "Mobile homes."),
    V("svi_ep_crowd", "% crowded housing", "svi", "Community context (SVI)", "%", "Occupied units with more people than rooms."),
    V("svi_ep_noveh", "% no vehicle", "svi", "Community context (SVI)", "%", "Households with no vehicle."),
    V("svi_ep_noint", "% no internet", "svi", "Community context (SVI)", "%", "Households without a broadband internet subscription (supplemental SVI variable). Relevant for home-based or digital intervention components."),
    V("svi_pop2020", "District population, 2020", "svi", "Community context (SVI)", "people", "2020 Census population living inside the district boundary (used as the weight)."),
    V("svi_n_tracts", "Census tracts in district", "svi", "Community context (SVI)", "tracts", "Number of populated tracts that overlap the district."),
]
