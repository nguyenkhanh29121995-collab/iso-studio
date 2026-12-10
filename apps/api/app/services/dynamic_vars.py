"""Postman dynamic variables for the server side (V98): {{$guid}}, {{$timestamp}}, {{$randomEmail}}…

The Collection Runner, monitors and scheduled runs resolve {{variables}} on the server
(app/_legacy.py: substitute). Names starting with $ are generated fresh on every use, exactly like the
browser (frontend/public/dynamic-vars.js holds the same list; tests/check_dynamic_vars.py keeps them equal).
A variable the user defined with the same name wins.
"""
from __future__ import annotations

import random
import string
import time
import uuid
from datetime import datetime, timedelta, timezone

_r = random.SystemRandom()
pick = _r.choice


def _int(a, b):
    return _r.randint(a, b)


def _hex(n):
    return "".join(pick("0123456789abcdef") for _ in range(n))


def _alnum(n):
    return "".join(pick(string.ascii_lowercase + string.digits) for _ in range(n))


FIRST = ["James", "Mary", "John", "Patricia", "Robert", "Jennifer", "Michael", "Linda", "David", "Elizabeth", "Daniel", "Sarah", "Kevin", "Laura", "Anh", "Minh", "Linh", "Huong", "Tuan", "Lan"]
LAST = ["Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Wilson", "Taylor", "Nguyen", "Tran", "Le", "Pham", "Hoang", "Vu", "Dang", "Bui"]
WORDS = ["alpha", "bravo", "cloud", "delta", "echo", "forest", "galaxy", "harbor", "island", "jungle", "kernel", "lunar", "matrix", "nebula", "orbit", "pixel", "quantum", "river", "signal", "tiger", "ultra", "vector", "willow", "xenon", "yellow", "zephyr"]
LOREM = ("lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua "
         "enim minim veniam quis nostrud exercitation ullamco laboris nisi aliquip commodo consequat").split()
CITIES = ["Hanoi", "Ho Chi Minh City", "Da Nang", "London", "Paris", "Berlin", "Tokyo", "Seoul", "Singapore", "Sydney", "New York", "Toronto"]
COUNTRIES = [("Vietnam", "VN"), ("United States", "US"), ("United Kingdom", "GB"), ("France", "FR"), ("Germany", "DE"), ("Japan", "JP"), ("Korea", "KR"), ("Singapore", "SG"), ("Australia", "AU"), ("Canada", "CA")]
STREETS = ["Main", "Oak", "Pine", "Maple", "Cedar", "Elm", "Lake", "Hill", "Park", "River", "Le Loi", "Tran Hung Dao"]
DOMAINS = ["com", "net", "org", "io", "info", "biz", "vn"]
JOBS_AREA = ["Solutions", "Program", "Brand", "Security", "Research", "Marketing", "Implementation", "Integration", "Operations", "Infrastructure", "Data", "Quality", "Mobility", "Accounts", "Metrics"]
JOBS_DESC = ["Lead", "Senior", "Direct", "Corporate", "Dynamic", "Future", "Product", "National", "Regional", "Central", "Global", "Customer", "Internal", "Chief", "Principal"]
JOBS_TYPE = ["Supervisor", "Associate", "Executive", "Officer", "Manager", "Engineer", "Specialist", "Director", "Coordinator", "Administrator", "Architect", "Analyst", "Designer", "Developer", "Consultant"]
ADJ = ["small", "ergonomic", "rustic", "intelligent", "gorgeous", "incredible", "fantastic", "practical", "sleek", "awesome", "generic", "handcrafted", "refined", "unbranded", "tasty"]
MATERIAL = ["Steel", "Wooden", "Concrete", "Plastic", "Cotton", "Granite", "Rubber", "Metal", "Soft", "Fresh", "Frozen"]
PRODUCT = ["Chair", "Car", "Computer", "Keyboard", "Mouse", "Bike", "Ball", "Gloves", "Pants", "Shirt", "Table", "Shoes", "Hat", "Towels", "Soap", "Cheese", "Pizza", "Salad"]
DEPT = ["Books", "Movies", "Music", "Games", "Electronics", "Computers", "Home", "Garden", "Tools", "Grocery", "Health", "Beauty", "Toys", "Kids", "Clothing", "Shoes", "Sports", "Outdoors", "Automotive"]
COMPANY_SUFFIX = ["Inc", "and Sons", "LLC", "Group"]
CURRENCIES = [("USD", "US Dollar", "$"), ("EUR", "Euro", "€"), ("GBP", "Pound Sterling", "£"), ("JPY", "Yen", "¥"), ("VND", "Dong", "₫"), ("SGD", "Singapore Dollar", "$")]
FILE_TYPES = [("pdf", "application/pdf"), ("png", "image/png"), ("jpg", "image/jpeg"), ("json", "application/json"), ("txt", "text/plain"), ("csv", "text/csv"), ("xml", "application/xml"), ("zip", "application/zip"), ("mp3", "audio/mpeg"), ("mp4", "video/mp4")]
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
COLORS = ["red", "green", "blue", "yellow", "orange", "purple", "pink", "black", "white", "gray", "cyan", "magenta", "lime", "teal", "indigo", "violet", "gold", "silver"]
ABBR = ["TCP", "HTTP", "SDD", "RAM", "GB", "CSS", "SSL", "SQL", "FTP", "PCI", "AI", "RSS", "XML", "HDD", "SMTP", "SMS", "USB", "PNG", "JSON", "XSS"]
LOCALES = ["en", "vi", "fr", "de", "ja", "ko", "es", "it", "pt_BR", "zh_CN", "ru", "nl"]
UA = ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
      "Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0"]
DB_COL = ["id", "title", "name", "email", "phone", "token", "group", "category", "password", "comment", "avatar", "status", "createdAt", "updatedAt"]
DB_TYPE = ["int", "varchar", "text", "date", "datetime", "tinyint", "time", "timestamp", "bigint", "decimal", "float", "double", "boolean", "blob", "enum"]
DB_COLL = ["utf8_unicode_ci", "utf8_general_ci", "utf8_bin", "ascii_bin", "ascii_general_ci"]
DB_ENGINE = ["InnoDB", "MyISAM", "MEMORY", "CSV", "BLACKHOLE", "ARCHIVE"]
NOUNS = ["driver", "protocol", "bandwidth", "panel", "microchip", "program", "port", "card", "array", "interface", "system", "sensor", "firewall", "pixel", "alarm", "feed", "monitor", "application"]
VERBS = ["back up", "bypass", "hack", "override", "compress", "copy", "navigate", "index", "connect", "generate", "quantify", "calculate", "synthesize", "transmit", "parse"]
ING = ["backing up", "bypassing", "hacking", "overriding", "compressing", "copying", "navigating", "indexing", "connecting", "generating", "calculating", "parsing"]
STREET_KIND = ["Street", "Avenue", "Road", "Lane"]


def _words(n):
    return " ".join(pick(LOREM) for _ in range(n))


def _sentence():
    w = _words(_int(5, 12))
    return w[:1].upper() + w[1:] + "."


def _date(a, b):
    d = datetime.now(timezone.utc) + timedelta(days=_int(a, b), seconds=_int(0, 86400))
    return d.strftime("%a %b %d %Y %H:%M:%S GMT+0000 (Coordinated Universal Time)")


def _first():
    return pick(FIRST)


def _last():
    return pick(LAST)


def _domain_word():
    return pick(WORDS) + "-" + pick(WORDS)


GENERATORS = {
    "$guid": lambda: str(uuid.uuid4()),
    "$timestamp": lambda: str(int(time.time())),
    "$isoTimestamp": lambda: datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + "%03dZ" % (int(time.time() * 1000) % 1000),
    "$randomUUID": lambda: str(uuid.uuid4()),
    "$randomAlphaNumeric": lambda: _alnum(1),
    "$randomBoolean": lambda: pick(["true", "false"]),
    "$randomInt": lambda: str(_int(0, 1000)),
    "$randomColor": lambda: pick(COLORS),
    "$randomHexColor": lambda: "#" + _hex(6),
    "$randomAbbreviation": lambda: pick(ABBR),
    "$randomIP": lambda: ".".join(str(x) for x in (_int(1, 254), _int(0, 255), _int(0, 255), _int(1, 254))),
    "$randomIPV6": lambda: ":".join(_hex(4) for _ in range(8)),
    "$randomMACAddress": lambda: ":".join(_hex(2) for _ in range(6)),
    "$randomPassword": lambda: _alnum(15),
    "$randomLocale": lambda: pick(LOCALES),
    "$randomUserAgent": lambda: pick(UA),
    "$randomProtocol": lambda: pick(["http", "https"]),
    "$randomSemver": lambda: "%d.%d.%d" % (_int(0, 9), _int(0, 20), _int(0, 30)),
    "$randomFirstName": _first,
    "$randomLastName": _last,
    "$randomFullName": lambda: _first() + " " + _last(),
    "$randomNamePrefix": lambda: pick(["Mr.", "Mrs.", "Ms.", "Miss", "Dr."]),
    "$randomNameSuffix": lambda: pick(["Jr.", "Sr.", "I", "II", "III", "IV", "V", "MD", "DDS", "PhD", "DVM"]),
    "$randomJobArea": lambda: pick(JOBS_AREA),
    "$randomJobDescriptor": lambda: pick(JOBS_DESC),
    "$randomJobTitle": lambda: " ".join((pick(JOBS_DESC), pick(JOBS_AREA), pick(JOBS_TYPE))),
    "$randomJobType": lambda: pick(JOBS_TYPE),
    "$randomPhoneNumber": lambda: "%d-%d-%d" % (_int(200, 999), _int(200, 999), _int(1000, 9999)),
    "$randomPhoneNumberExt": lambda: "%d-%d-%d-%d" % (_int(1, 99), _int(200, 999), _int(200, 999), _int(1000, 9999)),
    "$randomCity": lambda: pick(CITIES),
    "$randomStreetName": lambda: pick(STREETS) + " " + pick(STREET_KIND),
    "$randomStreetAddress": lambda: "%d %s %s" % (_int(1, 9999), pick(STREETS), pick(STREET_KIND)),
    "$randomCountry": lambda: pick(COUNTRIES)[0],
    "$randomCountryCode": lambda: pick(COUNTRIES)[1],
    "$randomLatitude": lambda: "%.4f" % (_r.random() * 180 - 90),
    "$randomLongitude": lambda: "%.4f" % (_r.random() * 360 - 180),
    "$randomAvatarImage": lambda: "https://i.pravatar.cc/150?u=" + _alnum(8),
    "$randomImageUrl": lambda: "https://picsum.photos/640/480?random=%d" % _int(1, 99999),
    "$randomBankAccount": lambda: str(_int(10000000, 99999999)),
    "$randomBankAccountName": lambda: pick(["Home Loan", "Checking", "Savings", "Money Market", "Credit Card", "Investment", "Personal Loan", "Auto Loan"]) + " Account",
    "$randomCreditCardMask": lambda: str(_int(1000, 9999)),
    "$randomBankAccountBic": lambda: _alnum(4).upper() + pick(["VN", "GB", "US", "DE"]) + _alnum(2).upper(),
    "$randomBankAccountIban": lambda: pick(["VN", "GB", "DE", "FR"]) + str(_int(10, 99)) + "".join(str(_int(1000, 9999)) for _ in range(4)),
    "$randomTransactionType": lambda: pick(["invoice", "payment", "deposit", "withdrawal"]),
    "$randomCurrencyCode": lambda: pick(CURRENCIES)[0],
    "$randomCurrencyName": lambda: pick(CURRENCIES)[1],
    "$randomCurrencySymbol": lambda: pick(CURRENCIES)[2],
    "$randomBitcoin": lambda: pick(["1", "3"]) + _alnum(33),
    "$randomPrice": lambda: "%.2f" % (_r.random() * 1000),
    "$randomCompanyName": lambda: _last() + " " + pick(COMPANY_SUFFIX),
    "$randomCompanySuffix": lambda: pick(COMPANY_SUFFIX),
    "$randomBs": lambda: " ".join((pick(["synergize", "leverage", "empower", "streamline"]), pick(["scalable", "robust", "b2b", "real-time"]), pick(["platforms", "solutions", "paradigms", "markets"]))),
    "$randomCatchPhrase": lambda: " ".join((pick(ADJ).capitalize(), pick(["client-driven", "bottom-line", "zero tolerance", "mission-critical"]), pick(["framework", "approach", "service-desk", "website"]))),
    "$randomDomainName": lambda: _domain_word() + "." + pick(DOMAINS),
    "$randomDomainSuffix": lambda: pick(DOMAINS),
    "$randomDomainWord": _domain_word,
    "$randomEmail": lambda: "%s.%s%d@%s" % (_first().lower(), _last().lower(), _int(1, 99), pick(["gmail.com", "yahoo.com", "hotmail.com", "outlook.com"])),
    "$randomExampleEmail": lambda: "%s.%s@example.%s" % (_first().lower(), _last().lower(), pick(["com", "net", "org"])),
    "$randomUserName": lambda: "%s%s%s%d" % (_first(), pick([".", "_"]), _last(), _int(1, 99)),
    "$randomUrl": lambda: pick(["http", "https"]) + "://" + _domain_word() + "." + pick(DOMAINS),
    "$randomFileName": lambda: "%s_%s.%s" % (pick(WORDS), pick(WORDS), pick(FILE_TYPES)[0]),
    "$randomFileType": lambda: pick(["application", "audio", "image", "text", "video"]),
    "$randomFileExt": lambda: pick(FILE_TYPES)[0],
    "$randomCommonFileName": lambda: pick(WORDS) + "." + pick(["pdf", "png", "jpg", "txt", "json"]),
    "$randomCommonFileType": lambda: pick(["application", "audio", "image", "text", "video"]),
    "$randomCommonFileExt": lambda: pick(["pdf", "png", "jpg", "txt", "json", "mp4", "mp3"]),
    "$randomFilePath": lambda: "/%s/%s/%s.%s" % (pick(WORDS), pick(WORDS), pick(WORDS), pick(FILE_TYPES)[0]),
    "$randomDirectoryPath": lambda: "/%s/%s/%s" % (pick(["usr", "var", "opt", "home", "etc"]), pick(WORDS), pick(WORDS)),
    "$randomMimeType": lambda: pick(FILE_TYPES)[1],
    "$randomProduct": lambda: pick(PRODUCT),
    "$randomProductAdjective": lambda: pick(ADJ),
    "$randomProductMaterial": lambda: pick(MATERIAL),
    "$randomProductName": lambda: " ".join((pick(ADJ).capitalize(), pick(MATERIAL), pick(PRODUCT))),
    "$randomDepartment": lambda: pick(DEPT),
    "$randomNoun": lambda: pick(NOUNS),
    "$randomVerb": lambda: pick(VERBS),
    "$randomIngverb": lambda: pick(ING),
    "$randomAdjective": lambda: pick(ADJ),
    "$randomWord": lambda: pick(WORDS),
    "$randomWords": lambda: " ".join(pick(WORDS) for _ in range(_int(2, 5))),
    "$randomPhrase": lambda: "If we %s the %s, we can get to the %s %s through the %s!" % (pick(VERBS), pick(NOUNS), pick(ADJ), pick(NOUNS), pick(NOUNS)),
    "$randomLoremWord": lambda: pick(LOREM),
    "$randomLoremWords": lambda: _words(3),
    "$randomLoremSentence": _sentence,
    "$randomLoremSentences": lambda: " ".join(_sentence() for _ in range(_int(2, 6))),
    "$randomLoremParagraph": lambda: " ".join(_sentence() for _ in range(3)),
    "$randomLoremParagraphs": lambda: "\n \r".join(" ".join(_sentence() for _ in range(3)) for _ in range(3)),
    "$randomLoremText": lambda: " ".join(_sentence() for _ in range(_int(1, 4))),
    "$randomLoremSlug": lambda: _words(3).replace(" ", "-"),
    "$randomLoremLines": lambda: "\n".join(_sentence() for _ in range(_int(1, 5))),
    "$randomDateFuture": lambda: _date(1, 365),
    "$randomDatePast": lambda: _date(-365, -1),
    "$randomDateRecent": lambda: _date(-1, 0),
    "$randomWeekday": lambda: pick(WEEKDAYS),
    "$randomMonth": lambda: pick(MONTHS),
    "$randomDatabaseColumn": lambda: pick(DB_COL),
    "$randomDatabaseType": lambda: pick(DB_TYPE),
    "$randomDatabaseCollation": lambda: pick(DB_COLL),
    "$randomDatabaseEngine": lambda: pick(DB_ENGINE),
}


def is_dynamic(name: str) -> bool:
    return name in GENERATORS


def value(name: str) -> str:
    return GENERATORS[name]()
