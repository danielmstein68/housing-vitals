"""What the portal tracks: geographies, indicators, and the source series behind each.

To add a series, add an entry under the indicator's `series` map: geo id -> source spec.
Source specs:
  ("fred", SERIES_ID, scope_label)
  ("zillow", DATASET_KEY, REGION_ID, scope_label)
"""

GEOS = [
    # id, name, level, parent
    {"id": "us", "name": "United States", "level": "nation", "parent": None},
    {"id": "ny", "name": "New York State", "level": "state", "parent": "us"},
    {"id": "nyc", "name": "New York City", "level": "city", "parent": "ny"},
    {"id": "ca", "name": "California", "level": "state", "parent": "us"},
    {"id": "sf", "name": "San Francisco", "level": "city", "parent": "ca"},
    {"id": "ky", "name": "Kentucky", "level": "state", "parent": "us"},
    {"id": "lex", "name": "Lexington", "level": "city", "parent": "ky"},
]

ZILLOW_BASE = "https://files.zillowstatic.com/research/public_csvs"
ZILLOW_FILES = {
    "zhvi_metro": f"{ZILLOW_BASE}/zhvi/Metro_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv",
    "zhvi_state": f"{ZILLOW_BASE}/zhvi/State_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv",
    "zhvi_city": f"{ZILLOW_BASE}/zhvi/City_zhvi_uc_sfrcondo_tier_0.33_0.67_sm_sa_month.csv",
    "zori_metro": f"{ZILLOW_BASE}/zori/Metro_zori_uc_sfrcondomfr_sm_month.csv",
    "zori_city": f"{ZILLOW_BASE}/zori/City_zori_uc_sfrcondomfr_sm_month.csv",
}

# Zillow RegionIDs
Z_US = "102001"
Z_NYC, Z_SF, Z_LEX = "6181", "20330", "25574"
Z_STATE = {"ny": "New York", "ca": "California", "ky": "Kentucky"}  # matched on RegionName

NYC_METRO = "New York-Newark-Jersey City metro"
SF_METRO = "San Francisco-Oakland-Berkeley metro"
LEX_METRO = "Lexington-Fayette metro"

# pressure: a high reading means more stress for buyers/renters (prices, rates, rents).
# relief:   a high reading means more slack (listings, vacancy, supply).
# neutral:  no normative direction.
SECTIONS = [
    ("prices", "Prices"),
    ("rents", "Rents"),
    ("supply", "Supply & market"),
    ("finance", "Finance & affordability"),
    ("occupancy", "Occupancy"),
    ("context", "Labor context"),
]

INDICATORS = [
    {
        "id": "home_value", "section": "prices", "name": "Typical home value",
        "unit": "usd", "higher_is": "pressure", "signal_on": "yoy",
        "desc": "Zillow Home Value Index (ZHVI): smoothed, seasonally adjusted typical value of homes in the 35th–65th percentile range.",
        "series": {
            "us": ("zillow", "zhvi_metro", Z_US, "United States"),
            "ny": ("zillow", "zhvi_state", Z_STATE["ny"], "New York State"),
            "nyc": ("zillow", "zhvi_city", Z_NYC, "New York City"),
            "ca": ("zillow", "zhvi_state", Z_STATE["ca"], "California"),
            "sf": ("zillow", "zhvi_city", Z_SF, "City of San Francisco"),
            "ky": ("zillow", "zhvi_state", Z_STATE["ky"], "Kentucky"),
            "lex": ("zillow", "zhvi_city", Z_LEX, "Lexington-Fayette"),
        },
    },
    {
        "id": "hpi", "section": "prices", "name": "Repeat-sales price index",
        "unit": "index", "higher_is": "pressure", "signal_on": "yoy",
        "desc": "Repeat-sales house price index: S&P CoreLogic Case-Shiller where available (US, NY, SF), FHFA all-transactions otherwise. Compare growth rates, not levels, across geographies.",
        "series": {
            "us": ("fred", "CSUSHPISA", "United States (Case-Shiller National, SA)"),
            "ny": ("fred", "NYSTHPI", "New York State (FHFA all-transactions)"),
            "nyc": ("fred", "NYXRSA", "New York metro (Case-Shiller, SA)"),
            "ca": ("fred", "CASTHPI", "California (FHFA all-transactions)"),
            "sf": ("fred", "SFXRSA", "San Francisco metro (Case-Shiller, SA)"),
            "ky": ("fred", "KYSTHPI", "Kentucky (FHFA all-transactions)"),
            "lex": ("fred", "ATNHPIUS30460Q", LEX_METRO + " (FHFA all-transactions)"),
        },
    },
    {
        "id": "listing_price", "section": "prices", "name": "Median listing price",
        "unit": "usd", "higher_is": "pressure", "signal_on": "yoy",
        "desc": "Realtor.com median listing price of active listings.",
        "series": {
            "us": ("fred", "MEDLISPRIUS", "United States"),
            "ny": ("fred", "MEDLISPRINY", "New York State"),
            "nyc": ("fred", "MEDLISPRI35620", NYC_METRO),
            "ca": ("fred", "MEDLISPRICA", "California"),
            "sf": ("fred", "MEDLISPRI41860", SF_METRO),
            "ky": ("fred", "MEDLISPRIKY", "Kentucky"),
            "lex": ("fred", "MEDLISPRI30460", LEX_METRO),
        },
    },
    {
        "id": "rent", "section": "rents", "name": "Typical asking rent",
        "unit": "usd", "higher_is": "pressure", "signal_on": "yoy",
        "desc": "Zillow Observed Rent Index (ZORI): smoothed typical observed market asking rent, all home types.",
        "series": {
            "us": ("zillow", "zori_metro", Z_US, "United States"),
            "nyc": ("zillow", "zori_city", Z_NYC, "New York City"),
            "sf": ("zillow", "zori_city", Z_SF, "City of San Francisco"),
            "lex": ("zillow", "zori_city", Z_LEX, "Lexington-Fayette"),
        },
    },
    {
        "id": "cpi_rent", "section": "rents", "name": "CPI: rent of primary residence",
        "unit": "index", "higher_is": "pressure", "signal_on": "yoy",
        "desc": "BLS CPI-U rent of primary residence (seasonally adjusted). Tracks rents paid by all tenants, so it lags asking-rent measures.",
        "series": {"us": ("fred", "CUSR0000SEHA", "U.S. city average")},
    },
    {
        "id": "active_listings", "section": "supply", "name": "Active listings",
        "unit": "count", "higher_is": "relief", "signal_on": "level",
        "desc": "Realtor.com count of active for-sale listings.",
        "series": {
            "us": ("fred", "ACTLISCOUUS", "United States"),
            "ny": ("fred", "ACTLISCOUNY", "New York State"),
            "nyc": ("fred", "ACTLISCOU35620", NYC_METRO),
            "ca": ("fred", "ACTLISCOUCA", "California"),
            "sf": ("fred", "ACTLISCOU41860", SF_METRO),
            "ky": ("fred", "ACTLISCOUKY", "Kentucky"),
            "lex": ("fred", "ACTLISCOU30460", LEX_METRO),
        },
    },
    {
        "id": "days_on_market", "section": "supply", "name": "Median days on market",
        "unit": "days", "higher_is": "relief", "signal_on": "level",
        "desc": "Realtor.com median days a listing is on the market.",
        "series": {
            "us": ("fred", "MEDDAYONMARUS", "United States"),
            "ny": ("fred", "MEDDAYONMARNY", "New York State"),
            "nyc": ("fred", "MEDDAYONMAR35620", NYC_METRO),
            "ca": ("fred", "MEDDAYONMARCA", "California"),
            "sf": ("fred", "MEDDAYONMAR41860", SF_METRO),
            "ky": ("fred", "MEDDAYONMARKY", "Kentucky"),
            "lex": ("fred", "MEDDAYONMAR30460", LEX_METRO),
        },
    },
    {
        "id": "permits", "section": "supply", "name": "Housing units permitted (12 mo)",
        "unit": "units", "higher_is": "relief", "signal_on": "level", "ttm": True,
        "desc": "Census Building Permits Survey: new private housing units authorized over the trailing 12 months. States and metros sum the last 12 monthly counts; the US averages the last 12 seasonally adjusted annual rates.",
        "series": {
            "us": ("fred", "PERMIT", "United States"),
            "ny": ("fred", "NYBPPRIVSA", "New York State"),
            "nyc": ("fred", "NEWY636BPPRIVSA", NYC_METRO),
            "ca": ("fred", "CABPPRIVSA", "California"),
            "sf": ("fred", "SANF806BPPRIVSA", SF_METRO),
            "ky": ("fred", "KYBPPRIVSA", "Kentucky"),
        },
    },
    {
        "id": "starts", "section": "supply", "name": "Housing starts",
        "unit": "units", "higher_is": "relief", "signal_on": "level",
        "desc": "Census new privately owned housing units started, SAAR (thousands).",
        "series": {"us": ("fred", "HOUST", "United States (SAAR, thousands)")},
    },
    {
        "id": "completions", "section": "supply", "name": "Housing completions",
        "unit": "units", "higher_is": "relief", "signal_on": "level",
        "desc": "Census new privately owned housing units completed, SAAR (thousands).",
        "series": {"us": ("fred", "COMPUTSA", "United States (SAAR, thousands)")},
    },
    {
        "id": "new_home_sales", "section": "supply", "name": "New single-family home sales",
        "unit": "units", "higher_is": "neutral", "signal_on": "level",
        "desc": "Census new one-family houses sold, SAAR (thousands).",
        "series": {"us": ("fred", "HSN1F", "United States (SAAR, thousands)")},
    },
    {
        "id": "months_supply", "section": "supply", "name": "Months' supply of new homes",
        "unit": "months", "higher_is": "relief", "signal_on": "level",
        "desc": "Census ratio of new houses for sale to new houses sold.",
        "series": {"us": ("fred", "MSACSR", "United States")},
    },
    {
        "id": "mortgage_rate", "section": "finance", "name": "30-year mortgage rate",
        "unit": "pct", "higher_is": "pressure", "signal_on": "level",
        "desc": "Freddie Mac Primary Mortgage Market Survey, 30-year fixed average (weekly). National series; applies to every geography.",
        "series": {"us": ("fred", "MORTGAGE30US", "United States")},
    },
    {
        "id": "mortgage_payment", "section": "finance", "name": "Monthly payment on typical home",
        "unit": "usd", "higher_is": "pressure", "signal_on": "level",
        "desc": "Derived: principal and interest on the Zillow typical home value with 20% down, at that month's average 30-year rate. Excludes taxes and insurance.",
        "derived": "mortgage_payment",
        "series": {},  # filled in for every geo that has home_value
    },
    {
        "id": "delinquency", "section": "finance", "name": "Mortgage delinquency rate",
        "unit": "pct", "higher_is": "pressure", "signal_on": "level",
        "desc": "Federal Reserve delinquency rate on single-family residential mortgages, all commercial banks (SA).",
        "series": {"us": ("fred", "DRSFRMACBS", "United States")},
    },
    {
        "id": "rental_vacancy", "section": "occupancy", "name": "Rental vacancy rate",
        "unit": "pct", "higher_is": "relief", "signal_on": "level",
        "desc": "Census Housing Vacancies and Homeownership survey. US is quarterly; states are annual.",
        "series": {
            "us": ("fred", "RRVRUSQ156N", "United States (quarterly)"),
            "ny": ("fred", "NYRVAC", "New York State (annual)"),
            "ca": ("fred", "CARVAC", "California (annual)"),
            "ky": ("fred", "KYRVAC", "Kentucky (annual)"),
        },
    },
    {
        "id": "homeownership", "section": "occupancy", "name": "Homeownership rate",
        "unit": "pct", "higher_is": "neutral", "signal_on": "level",
        "desc": "Census Housing Vacancies and Homeownership survey. US is quarterly; states are annual.",
        "series": {
            "us": ("fred", "RHORUSQ156N", "United States (quarterly)"),
            "ny": ("fred", "NYHOWN", "New York State (annual)"),
            "ca": ("fred", "CAHOWN", "California (annual)"),
            "ky": ("fred", "KYHOWN", "Kentucky (annual)"),
        },
    },
    {
        "id": "unemployment", "section": "context", "name": "Unemployment rate",
        "unit": "pct", "higher_is": "pressure", "signal_on": "level",
        "desc": "BLS unemployment rate. US and states seasonally adjusted; metros not seasonally adjusted.",
        "series": {
            "us": ("fred", "UNRATE", "United States (SA)"),
            "ny": ("fred", "NYUR", "New York State (SA)"),
            "nyc": ("fred", "NEWY636URN", NYC_METRO + " (NSA)"),
            "ca": ("fred", "CAUR", "California (SA)"),
            "sf": ("fred", "SANF806URN", SF_METRO + " (NSA)"),
            "ky": ("fred", "KYUR", "Kentucky (SA)"),
            "lex": ("fred", "LEXI421URN", LEX_METRO + " (NSA)"),
        },
    },
]
