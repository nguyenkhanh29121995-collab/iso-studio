/* Postman dynamic variables: {{$guid}}, {{$timestamp}}, {{$randomEmail}}… (V98).
 *
 * Names that start with $ are not declared anywhere and never appear in a Variables tab: each time one
 * is resolved it produces a NEW value. They work in the URL, params, headers, auth and body, in the
 * Collection Runner / monitors (the server has the same list: app/services/dynamic_vars.py), and in
 * scripts through pm.variables.replaceIn("{{$guid}}") — pm.variables.get("$guid") is undefined, as in
 * Postman.
 *
 * window.AEWDynamicVars = { list: [{name, desc}], has(name), get(name), replace(text) }
 * The generators live in one self-contained factory (no window / document), so the script sandbox's
 * Web Worker can build the same set from AEWDynamicVars.factorySource.
 */
(function () {
  'use strict';
  if (window.AEWDynamicVars) return;
  function factory() {
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const hex = n => Array.from({ length: n }, () => '0123456789abcdef'[int(0, 15)]).join('');
    const alnum = n => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[int(0, 35)]).join('');
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const uuid = () => {
      try { if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID(); } catch (_) { }
      const h = hex(32).split(''); h[12] = '4'; h[16] = '89ab'[int(0, 3)];
      return h.slice(0, 8).join('') + '-' + h.slice(8, 12).join('') + '-' + h.slice(12, 16).join('') + '-' + h.slice(16, 20).join('') + '-' + h.slice(20).join('');
    };
    const FIRST = ['James', 'Mary', 'John', 'Patricia', 'Robert', 'Jennifer', 'Michael', 'Linda', 'David', 'Elizabeth', 'Daniel', 'Sarah', 'Kevin', 'Laura', 'Anh', 'Minh', 'Linh', 'Huong', 'Tuan', 'Lan'];
    const LAST = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Wilson', 'Taylor', 'Nguyen', 'Tran', 'Le', 'Pham', 'Hoang', 'Vu', 'Dang', 'Bui'];
    const WORDS = ['alpha', 'bravo', 'cloud', 'delta', 'echo', 'forest', 'galaxy', 'harbor', 'island', 'jungle', 'kernel', 'lunar', 'matrix', 'nebula', 'orbit', 'pixel', 'quantum', 'river', 'signal', 'tiger', 'ultra', 'vector', 'willow', 'xenon', 'yellow', 'zephyr'];
    const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim minim veniam quis nostrud exercitation ullamco laboris nisi aliquip commodo consequat'.split(' ');
    const CITIES = ['Hanoi', 'Ho Chi Minh City', 'Da Nang', 'London', 'Paris', 'Berlin', 'Tokyo', 'Seoul', 'Singapore', 'Sydney', 'New York', 'Toronto'];
    const COUNTRIES = [['Vietnam', 'VN'], ['United States', 'US'], ['United Kingdom', 'GB'], ['France', 'FR'], ['Germany', 'DE'], ['Japan', 'JP'], ['Korea', 'KR'], ['Singapore', 'SG'], ['Australia', 'AU'], ['Canada', 'CA']];
    const STREETS = ['Main', 'Oak', 'Pine', 'Maple', 'Cedar', 'Elm', 'Lake', 'Hill', 'Park', 'River', 'Le Loi', 'Tran Hung Dao'];
    const DOMAINS = ['com', 'net', 'org', 'io', 'info', 'biz', 'vn'];
    const JOBS_AREA = ['Solutions', 'Program', 'Brand', 'Security', 'Research', 'Marketing', 'Directives', 'Implementation', 'Integration', 'Functionality', 'Response', 'Paradigm', 'Tactics', 'Identity', 'Markets', 'Group', 'Division', 'Applications', 'Optimization', 'Operations', 'Infrastructure', 'Intranet', 'Communications', 'Web', 'Branding', 'Quality', 'Assurance', 'Mobility', 'Accounts', 'Data', 'Creative', 'Configuration', 'Accountability', 'Interactions', 'Factors', 'Usability', 'Metrics'];
    const JOBS_DESC = ['Lead', 'Senior', 'Direct', 'Corporate', 'Dynamic', 'Future', 'Product', 'National', 'Regional', 'District', 'Central', 'Global', 'Customer', 'Investor', 'Dynamic', 'International', 'Legacy', 'Forward', 'Internal', 'Human', 'Chief', 'Principal'];
    const JOBS_TYPE = ['Supervisor', 'Associate', 'Executive', 'Liaison', 'Officer', 'Manager', 'Engineer', 'Specialist', 'Director', 'Coordinator', 'Administrator', 'Architect', 'Analyst', 'Designer', 'Planner', 'Orchestrator', 'Technician', 'Developer', 'Producer', 'Consultant', 'Assistant', 'Facilitator', 'Agent', 'Representative', 'Strategist'];
    const ADJ = ['small', 'ergonomic', 'rustic', 'intelligent', 'gorgeous', 'incredible', 'fantastic', 'practical', 'sleek', 'awesome', 'generic', 'handcrafted', 'handmade', 'licensed', 'refined', 'unbranded', 'tasty'];
    const MATERIAL = ['Steel', 'Wooden', 'Concrete', 'Plastic', 'Cotton', 'Granite', 'Rubber', 'Metal', 'Soft', 'Fresh', 'Frozen'];
    const PRODUCT = ['Chair', 'Car', 'Computer', 'Keyboard', 'Mouse', 'Bike', 'Ball', 'Gloves', 'Pants', 'Shirt', 'Table', 'Shoes', 'Hat', 'Towels', 'Soap', 'Tuna', 'Chicken', 'Fish', 'Cheese', 'Bacon', 'Pizza', 'Salad', 'Sausages', 'Chips'];
    const DEPT = ['Books', 'Movies', 'Music', 'Games', 'Electronics', 'Computers', 'Home', 'Garden', 'Tools', 'Grocery', 'Health', 'Beauty', 'Toys', 'Kids', 'Baby', 'Clothing', 'Shoes', 'Jewelery', 'Sports', 'Outdoors', 'Automotive', 'Industrial'];
    const COMPANY_SUFFIX = ['Inc', 'and Sons', 'LLC', 'Group'];
    const CURRENCIES = [['USD', 'US Dollar', '$'], ['EUR', 'Euro', '€'], ['GBP', 'Pound Sterling', '£'], ['JPY', 'Yen', '¥'], ['VND', 'Dong', '₫'], ['SGD', 'Singapore Dollar', '$']];
    const FILE_TYPES = [['pdf', 'application/pdf'], ['png', 'image/png'], ['jpg', 'image/jpeg'], ['json', 'application/json'], ['txt', 'text/plain'], ['csv', 'text/csv'], ['xml', 'application/xml'], ['zip', 'application/zip'], ['mp3', 'audio/mpeg'], ['mp4', 'video/mp4']];
    const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const COLORS = ['red', 'green', 'blue', 'yellow', 'orange', 'purple', 'pink', 'black', 'white', 'gray', 'cyan', 'magenta', 'lime', 'teal', 'indigo', 'violet', 'gold', 'silver'];
    const ABBR = ['TCP', 'HTTP', 'SDD', 'RAM', 'GB', 'CSS', 'SSL', 'AGP', 'SQL', 'FTP', 'PCI', 'AI', 'ADP', 'RSS', 'XML', 'EXE', 'COM', 'HDD', 'THX', 'SMTP', 'SMS', 'USB', 'PNG', 'SAS', 'IB', 'SCSI', 'JSON', 'XSS', 'JBOD'];
    const LOCALES = ['en', 'vi', 'fr', 'de', 'ja', 'ko', 'es', 'it', 'pt_BR', 'zh_CN', 'ru', 'nl'];
    const UA = ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_2) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15', 'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'];
    const DB_COL = ['id', 'title', 'name', 'email', 'phone', 'token', 'group', 'category', 'password', 'comment', 'avatar', 'status', 'createdAt', 'updatedAt'];
    const DB_TYPE = ['int', 'varchar', 'text', 'date', 'datetime', 'tinyint', 'time', 'timestamp', 'smallint', 'mediumint', 'bigint', 'decimal', 'float', 'double', 'real', 'bit', 'boolean', 'serial', 'blob', 'binary', 'enum', 'set', 'geometry', 'point'];
    const DB_COLL = ['utf8_unicode_ci', 'utf8_general_ci', 'utf8_bin', 'ascii_bin', 'ascii_general_ci', 'cp1250_bin', 'cp1250_general_ci'];
    const DB_ENGINE = ['InnoDB', 'MyISAM', 'MEMORY', 'CSV', 'BLACKHOLE', 'ARCHIVE'];
    const NOUNS = ['driver', 'protocol', 'bandwidth', 'panel', 'microchip', 'program', 'port', 'card', 'array', 'interface', 'system', 'sensor', 'firewall', 'hard drive', 'pixel', 'alarm', 'feed', 'monitor', 'application', 'transmitter', 'bus', 'circuit', 'capacitor', 'matrix'];
    const VERBS = ['back up', 'bypass', 'hack', 'override', 'compress', 'copy', 'navigate', 'index', 'connect', 'generate', 'quantify', 'calculate', 'synthesize', 'input', 'transmit', 'program', 'reboot', 'parse'];
    const ING = ['backing up', 'bypassing', 'hacking', 'overriding', 'compressing', 'copying', 'navigating', 'indexing', 'connecting', 'generating', 'quantifying', 'calculating', 'synthesizing', 'transmitting', 'programming', 'parsing'];
    const date = (fromDays, toDays) => new Date(Date.now() + int(fromDays, toDays) * 864e5 + int(0, 864e5)).toString();
    const words = n => Array.from({ length: n }, () => pick(LOREM)).join(' ');
    const sentence = () => cap(words(int(5, 12))) + '.';
    const first = () => pick(FIRST), last = () => pick(LAST);
    const domainWord = () => pick(WORDS) + '-' + pick(WORDS);
    const userName = () => first() + (Math.random() < .5 ? '.' : '_') + last() + int(1, 99);
    const iban = () => pick(['VN', 'GB', 'DE', 'FR']) + int(10, 99) + Array.from({ length: 4 }, () => String(int(1000, 9999))).join('');
    const G = {
      // Common
      $guid: ['A uuid-v4 style guid', uuid],
      $timestamp: ['The current UNIX timestamp in seconds', () => String(Math.floor(Date.now() / 1000))],
      $isoTimestamp: ['The current ISO timestamp at zero UTC', () => new Date().toISOString()],
      $randomUUID: ['A random 36-character UUID', uuid],
      // Text, numbers, and colors
      $randomAlphaNumeric: ['A random alpha-numeric character', () => alnum(1)],
      $randomBoolean: ['A random boolean value', () => String(Math.random() < .5)],
      $randomInt: ['A random integer between 0 and 1000', () => String(int(0, 1000))],
      $randomColor: ['A random color', () => pick(COLORS)],
      $randomHexColor: ['A random hex value', () => '#' + hex(6)],
      $randomAbbreviation: ['A random abbreviation', () => pick(ABBR)],
      // Internet and IP addresses
      $randomIP: ['A random IPv4 address', () => [int(1, 254), int(0, 255), int(0, 255), int(1, 254)].join('.')],
      $randomIPV6: ['A random IPv6 address', () => Array.from({ length: 8 }, () => hex(4)).join(':')],
      $randomMACAddress: ['A random MAC address', () => Array.from({ length: 6 }, () => hex(2)).join(':')],
      $randomPassword: ['A random 15-character alpha-numeric password', () => alnum(15)],
      $randomLocale: ['A random two-letter language code', () => pick(LOCALES)],
      $randomUserAgent: ['A random user agent', () => pick(UA)],
      $randomProtocol: ['A random internet protocol', () => pick(['http', 'https'])],
      $randomSemver: ['A random semantic version number', () => int(0, 9) + '.' + int(0, 20) + '.' + int(0, 30)],
      // Names
      $randomFirstName: ['A random first name', first],
      $randomLastName: ['A random last name', last],
      $randomFullName: ['A random first and last name', () => first() + ' ' + last()],
      $randomNamePrefix: ['A random name prefix', () => pick(['Mr.', 'Mrs.', 'Ms.', 'Miss', 'Dr.'])],
      $randomNameSuffix: ['A random name suffix', () => pick(['Jr.', 'Sr.', 'I', 'II', 'III', 'IV', 'V', 'MD', 'DDS', 'PhD', 'DVM'])],
      // Profession
      $randomJobArea: ['A random job area', () => pick(JOBS_AREA)],
      $randomJobDescriptor: ['A random job descriptor', () => pick(JOBS_DESC)],
      $randomJobTitle: ['A random job title', () => pick(JOBS_DESC) + ' ' + pick(JOBS_AREA) + ' ' + pick(JOBS_TYPE)],
      $randomJobType: ['A random job type', () => pick(JOBS_TYPE)],
      // Phone, address, and location
      $randomPhoneNumber: ['A random 10-digit phone number', () => int(200, 999) + '-' + int(200, 999) + '-' + int(1000, 9999)],
      $randomPhoneNumberExt: ['A random phone number with extension (12 digits)', () => int(1, 99) + '-' + int(200, 999) + '-' + int(200, 999) + '-' + int(1000, 9999)],
      $randomCity: ['A random city name', () => pick(CITIES)],
      $randomStreetName: ['A random street name', () => pick(STREETS) + ' ' + pick(['Street', 'Avenue', 'Road', 'Lane'])],
      $randomStreetAddress: ['A random street address', () => int(1, 9999) + ' ' + pick(STREETS) + ' ' + pick(['Street', 'Avenue', 'Road', 'Lane'])],
      $randomCountry: ['A random country', () => pick(COUNTRIES)[0]],
      $randomCountryCode: ['A random two-letter country code (ISO 3166-1 alpha-2)', () => pick(COUNTRIES)[1]],
      $randomLatitude: ['A random latitude coordinate', () => (Math.random() * 180 - 90).toFixed(4)],
      $randomLongitude: ['A random longitude coordinate', () => (Math.random() * 360 - 180).toFixed(4)],
      // Images
      $randomAvatarImage: ['A random avatar image', () => 'https://i.pravatar.cc/150?u=' + alnum(8)],
      $randomImageUrl: ['A URL of a random image', () => 'https://picsum.photos/640/480?random=' + int(1, 99999)],
      // Finance
      $randomBankAccount: ['A random 8-digit bank account number', () => String(int(10000000, 99999999))],
      $randomBankAccountName: ['A random bank account name', () => pick(['Home Loan', 'Checking', 'Savings', 'Money Market', 'Credit Card', 'Investment', 'Personal Loan', 'Auto Loan']) + ' Account'],
      $randomCreditCardMask: ['A random masked credit card number', () => String(int(1000, 9999))],
      $randomBankAccountBic: ['A random BIC (Bank Identifier Code)', () => alnum(4).toUpperCase() + pick(['VN', 'GB', 'US', 'DE']) + alnum(2).toUpperCase()],
      $randomBankAccountIban: ['A random 15-31 character IBAN (International Bank Account Number)', iban],
      $randomTransactionType: ['A random transaction type', () => pick(['invoice', 'payment', 'deposit', 'withdrawal'])],
      $randomCurrencyCode: ['A random 3-letter currency code (ISO-4217)', () => pick(CURRENCIES)[0]],
      $randomCurrencyName: ['A random currency name', () => pick(CURRENCIES)[1]],
      $randomCurrencySymbol: ['A random currency symbol', () => pick(CURRENCIES)[2]],
      $randomBitcoin: ['A random bitcoin address', () => pick(['1', '3']) + alnum(33)],
      $randomPrice: ['A random price between 0.00 and 1000.00', () => (Math.random() * 1000).toFixed(2)],
      // Business
      $randomCompanyName: ['A random company name', () => last() + ' ' + pick(COMPANY_SUFFIX)],
      $randomCompanySuffix: ['A random company suffix', () => pick(COMPANY_SUFFIX)],
      $randomBs: ['A random phrase of business-speak', () => pick(['synergize', 'leverage', 'empower', 'streamline']) + ' ' + pick(['scalable', 'robust', 'b2b', 'real-time']) + ' ' + pick(['platforms', 'solutions', 'paradigms', 'markets'])],
      $randomCatchPhrase: ['A random catchphrase', () => cap(pick(ADJ)) + ' ' + pick(['client-driven', 'bottom-line', 'zero tolerance', 'mission-critical']) + ' ' + pick(['framework', 'approach', 'service-desk', 'website'])],
      // Domains, emails, and usernames
      $randomDomainName: ['A random domain name', () => domainWord() + '.' + pick(DOMAINS)],
      $randomDomainSuffix: ['A random domain suffix', () => pick(DOMAINS)],
      $randomDomainWord: ['A random unqualified domain name', domainWord],
      $randomEmail: ['A random email address', () => (first() + '.' + last()).toLowerCase() + int(1, 99) + '@' + pick(['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'])],
      $randomExampleEmail: ['A random email address from an "example" domain', () => (first() + '.' + last()).toLowerCase() + '@example.' + pick(['com', 'net', 'org'])],
      $randomUserName: ['A random username', userName],
      $randomUrl: ['A random URL', () => pick(['http', 'https']) + '://' + domainWord() + '.' + pick(DOMAINS)],
      // Files and directories
      $randomFileName: ['A random file name (includes uncommon extensions)', () => pick(WORDS) + '_' + pick(WORDS) + '.' + pick(FILE_TYPES)[0]],
      $randomFileType: ['A random file type (includes uncommon file types)', () => pick(['application', 'audio', 'image', 'text', 'video'])],
      $randomFileExt: ['A random file extension (includes uncommon extensions)', () => pick(FILE_TYPES)[0]],
      $randomCommonFileName: ['A random file name', () => pick(WORDS) + '.' + pick(['pdf', 'png', 'jpg', 'txt', 'json'])],
      $randomCommonFileType: ['A random, common file type', () => pick(['application', 'audio', 'image', 'text', 'video'])],
      $randomCommonFileExt: ['A random, common file extension', () => pick(['pdf', 'png', 'jpg', 'txt', 'json', 'mp4', 'mp3'])],
      $randomFilePath: ['A random file path', () => '/' + pick(WORDS) + '/' + pick(WORDS) + '/' + pick(WORDS) + '.' + pick(FILE_TYPES)[0]],
      $randomDirectoryPath: ['A random directory path', () => '/' + pick(['usr', 'var', 'opt', 'home', 'etc']) + '/' + pick(WORDS) + '/' + pick(WORDS)],
      $randomMimeType: ['A random MIME type', () => pick(FILE_TYPES)[1]],
      // Stores
      $randomProduct: ['A random product', () => pick(PRODUCT)],
      $randomProductAdjective: ['A random product adjective', () => pick(ADJ)],
      $randomProductMaterial: ['A random product material', () => pick(MATERIAL)],
      $randomProductName: ['A random product name', () => cap(pick(ADJ)) + ' ' + pick(MATERIAL) + ' ' + pick(PRODUCT)],
      $randomDepartment: ['A random commerce category', () => pick(DEPT)],
      // Grammar
      $randomNoun: ['A random noun', () => pick(NOUNS)],
      $randomVerb: ['A random verb', () => pick(VERBS)],
      $randomIngverb: ['A random verb ending in "-ing"', () => pick(ING)],
      $randomAdjective: ['A random adjective', () => pick(ADJ)],
      $randomWord: ['A random word', () => pick(WORDS)],
      $randomWords: ['Some random words', () => Array.from({ length: int(2, 5) }, () => pick(WORDS)).join(' ')],
      $randomPhrase: ['A random phrase', () => 'If we ' + pick(VERBS) + ' the ' + pick(NOUNS) + ', we can get to the ' + pick(ADJ) + ' ' + pick(NOUNS) + ' through the ' + pick(NOUNS) + '!'],
      // Lorem ipsum
      $randomLoremWord: ['A random word of lorem ipsum text', () => pick(LOREM)],
      $randomLoremWords: ['Some random words of lorem ipsum text', () => words(3)],
      $randomLoremSentence: ['A random sentence of lorem ipsum text', sentence],
      $randomLoremSentences: ['A random 2 to 6 sentences of lorem ipsum text', () => Array.from({ length: int(2, 6) }, sentence).join(' ')],
      $randomLoremParagraph: ['A random paragraph of lorem ipsum text', () => Array.from({ length: 3 }, sentence).join(' ')],
      $randomLoremParagraphs: ['3 random paragraphs of lorem ipsum text', () => Array.from({ length: 3 }, () => Array.from({ length: 3 }, sentence).join(' ')).join('\n \r')],
      $randomLoremText: ['A random amount of lorem ipsum text', () => Array.from({ length: int(1, 4) }, sentence).join(' ')],
      $randomLoremSlug: ['A random lorem ipsum URL slug', () => words(3).replace(/ /g, '-')],
      $randomLoremLines: ['1 to 5 random lines of lorem ipsum', () => Array.from({ length: int(1, 5) }, sentence).join('\n')],
      // Dates
      $randomDateFuture: ['A random future datetime', () => date(1, 365)],
      $randomDatePast: ['A random past datetime', () => date(-365, -1)],
      $randomDateRecent: ['A random recent datetime', () => date(-1, 0)],
      $randomWeekday: ['A random weekday', () => pick(WEEKDAYS)],
      $randomMonth: ['A random month', () => pick(MONTHS)],
      // Databases
      $randomDatabaseColumn: ['A random database column name', () => pick(DB_COL)],
      $randomDatabaseType: ['A random database type', () => pick(DB_TYPE)],
      $randomDatabaseCollation: ['A random database collation', () => pick(DB_COLL)],
      $randomDatabaseEngine: ['A random database engine', () => pick(DB_ENGINE)]
    };
    const has = n => Object.prototype.hasOwnProperty.call(G, n);
    const get = n => has(n) ? G[n][1]() : undefined;
    /* V102: THE {{variable}} substitution — the runtime (URL, headers, body, auth, flows), pm.sendRequest,
       pm.variables.replaceIn (this factory also runs inside the script Worker) and Collection views all call
       this one function; app/_legacy.py substitute() follows the same rules and tests/fixtures/
       substitute_cases.json checks both. Rules (Postman's):
         - a name is [A-Za-z0-9_.$-]+, spaces inside the braces are allowed: {{ name }};
         - a variable you defined wins; then a dynamic one ({{$guid}}, a new value each time); else it stays;
         - a value may itself contain {{other}}: resolved again, up to 8 levels (no endless loops);
         - a defined value of null/undefined becomes an empty string.
       vars: a plain object (own keys only — {{constructor}} is not a variable) or a function name -> value
       (undefined = not defined). */
    const NAME = /\{\{\s*([\w.$-]+)\s*\}\}/g;
    const own = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
    const substitute = (text, vars) => {
      let value = String(text == null ? '' : text);
      if (value.indexOf('{{') < 0) return value;
      const look = typeof vars === 'function' ? vars : k => (own(vars, k) ? (vars[k] == null ? '' : vars[k]) : undefined);
      for (let i = 0; i < 8; i++) {
        const next = value.replace(NAME, (m, k) => {
          const v = look(k);
          if (v !== undefined) return v == null ? '' : String(v);
          return has(k) ? get(k) : m;
        });
        if (next === value) break;
        value = next;
      }
      return value;
    };
    const replace = (text, lookup) => substitute(text, lookup);   // pre-V102 name
    return { list: Object.keys(G).map(name => ({ name, desc: G[name][0] })), has, get, replace, substitute, NAME_SOURCE: NAME.source };
  }
  const api = factory();
  api.factorySource = '(' + factory.toString() + ')';
  window.AEWDynamicVars = api;
})();
