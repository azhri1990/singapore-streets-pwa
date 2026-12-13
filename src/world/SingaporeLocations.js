/**
 * Singapore Locations, Landmarks, and Areas
 * All based on real Singapore geography
 */

export const SingaporeAreas = {
    // Central
    'marina-bay': {
        name: 'Marina Bay',
        type: 'cbd',
        landmarks: ['Marina Bay Sands', 'Gardens by the Bay', 'ArtScience Museum', 'Merlion'],
        traffic: 'heavy',
        erp: true,
        description: 'Singapore\'s iconic waterfront CBD'
    },
    'orchard': {
        name: 'Orchard Road',
        type: 'shopping',
        landmarks: ['ION Orchard', 'Ngee Ann City', 'Paragon', 'Takashimaya'],
        traffic: 'very_heavy',
        erp: true,
        description: 'Singapore\'s premier shopping belt'
    },
    'raffles-place': {
        name: 'Raffles Place',
        type: 'cbd',
        landmarks: ['Raffles Place MRT', 'UOB Plaza', 'OCBC Centre'],
        traffic: 'heavy',
        erp: true,
        description: 'Financial district'
    },
    
    // Residential
    'toa-payoh': {
        name: 'Toa Payoh',
        type: 'hdb_estate',
        landmarks: ['Toa Payoh MRT', 'HDB Hub', 'Toa Payoh Stadium'],
        traffic: 'moderate',
        erp: false,
        description: 'First HDB new town'
    },
    'ang-mo-kio': {
        name: 'Ang Mo Kio',
        type: 'hdb_estate',
        landmarks: ['AMK Hub', 'Bishan-Ang Mo Kio Park'],
        traffic: 'moderate',
        erp: false,
        description: 'Large HDB estate'
    },
    'jurong': {
        name: 'Jurong',
        type: 'industrial',
        landmarks: ['Science Centre Singapore', 'Jurong Lake Gardens', 'Chinese Garden', 'Jurong Innovation District'],
        traffic: 'moderate',
        erp: false,
        description: 'Industrial and residential area (Bird Park moved to Mandai in 2023)'
    },
    'mandai': {
        name: 'Mandai',
        type: 'nature',
        landmarks: ['Singapore Zoo', 'Night Safari', 'River Wonders', 'Bird Paradise', 'Rainforest Wild Asia', 'Banyan Tree Mandai Rainforest Resort'], // v4.222 resort opened Apr 2025
        traffic: 'moderate',
        erp: false,
        description: 'Mandai wildlife reserve — Rainforest Wild Asia opened Mar 2025'
    },
    'tampines': {
        name: 'Tampines',
        type: 'hdb_estate',
        landmarks: ['Tampines Mall', 'Our Tampines Hub'],
        traffic: 'moderate',
        erp: false,
        description: 'Eastern HDB town'
    },
    'woodlands': {
        name: 'Woodlands',
        type: 'hdb_estate',
        landmarks: ['Woodlands Checkpoint', 'Causeway Point'],
        traffic: 'heavy',
        erp: false,
        description: 'Northern town near Malaysia'
    },
    
    // Cultural
    'chinatown': {
        name: 'Chinatown',
        type: 'cultural',
        landmarks: ['Buddha Tooth Relic Temple', 'Chinatown Complex', 'Maxwell Food Centre'],
        traffic: 'heavy',
        erp: false,
        description: 'Chinese heritage district'
    },
    'little-india': {
        name: 'Little India',
        type: 'cultural',
        landmarks: ['Mustafa Centre', 'Tekka Centre', 'Sri Veeramakaliamman Temple'],
        traffic: 'heavy',
        erp: false,
        description: 'Indian heritage district'
    },
    'kampong-glam': {
        name: 'Kampong Glam',
        type: 'cultural',
        landmarks: ['Sultan Mosque', 'Haji Lane', 'Arab Street'],
        traffic: 'moderate',
        erp: false,
        description: 'Malay/Arab heritage district'
    },
    
    // Other
    'sentosa': {
        name: 'Sentosa',
        type: 'resort',
        landmarks: ['Universal Studios Singapore', 'Singapore Oceanarium', 'Siloso Beach', 'Sensoryscape'],
        traffic: 'moderate',
        erp: false,
        description: 'Resort island — Oceanarium reopened Jul 2025, Minion Land Feb 2025'
    },
    'changi': {
        name: 'Changi',
        type: 'airport',
        landmarks: ['Changi Airport', 'Jewel Changi'],
        traffic: 'heavy',
        erp: false,
        description: 'International airport'
    },
    'punggol': {
        name: 'Punggol',
        type: 'hdb_estate',
        landmarks: ['Punggol Waterway Park', 'Coney Island', 'Punggol Coast MRT (NE18)', 'Punggol Coast Bus Interchange'], // v4.216 NE18 + interchange opened Dec 2024
        traffic: 'light',
        erp: false,
        description: 'Newest HDB town'
    }
};

export const SingaporeLandmarks = [
    { name: 'Merlion', location: 'marina-bay', type: 'statue', description: 'Singapore icon' },
    { name: 'Marina Bay Sands', location: 'marina-bay', type: 'hotel', description: 'Iconic hotel with sky park' },
    { name: 'Gardens by the Bay', location: 'marina-bay', type: 'park', description: 'Supertrees and domes' },
    { name: 'Esplanade', location: 'marina-bay', type: 'theatre', description: 'Durian-shaped theatre' },
    { name: 'Singapore Flyer', location: 'marina-bay', type: 'observation', description: 'Giant observation wheel' },
    { name: 'Buddha Tooth Relic Temple', location: 'chinatown', type: 'temple', description: 'Buddhist temple' },
    { name: 'Sultan Mosque', location: 'kampong-glam', type: 'mosque', description: 'Historic mosque' },
    { name: 'Mustafa Centre', location: 'little-india', type: 'shopping', description: '24-hour shopping' },
    { name: 'Changi Airport', location: 'changi', type: 'airport', description: 'World\'s best airport' },
    { name: 'Universal Studios Singapore', location: 'sentosa', type: 'theme_park', description: 'Theme park — Minion Land opened Feb 2025' },
    { name: 'Singapore Oceanarium', location: 'sentosa', type: 'aquarium', description: 'Reopened Jul 2025 (formerly S.E.A. Aquarium)' },
    { name: 'Rainforest Wild Asia', location: 'mandai', type: 'zoo', description: 'Adventure zoo park opened Mar 2025' },
    { name: 'Bird Paradise', location: 'mandai', type: 'aviary', description: 'Mandai bird park (replaced Jurong Bird Park)' }
];

export const SingaporeRoads = {
    'expressways': [
        { name: 'PIE', fullName: 'Pan Island Expressway', lanes: 4, erp: false },
        { name: 'ECP', fullName: 'East Coast Parkway', lanes: 4, erp: false },
        { name: 'CTE', fullName: 'Central Expressway', lanes: 3, erp: true },
        { name: 'AYE', fullName: 'Ayer Rajah Expressway', lanes: 4, erp: false },
        { name: 'BKE', fullName: 'Bukit Timah Expressway', lanes: 3, erp: false },
        { name: 'SLE', fullName: 'Seletar Expressway', lanes: 3, erp: false },
        { name: 'TPE', fullName: 'Tampines Expressway', lanes: 3, erp: false },
        { name: 'KJE', fullName: 'Kranji Expressway', lanes: 2, erp: false },
        { name: 'KPE', fullName: 'Kallang-Paya Lebar Expressway', lanes: 3, erp: true },
        { name: 'MCE', fullName: 'Marina Coastal Expressway', lanes: 5, erp: false },
        { name: 'NSC', fullName: 'North-South Corridor', lanes: 4, erp: false } // v4.206: staged opening from 2029 (delayed from 2027)
    ],
    'arterial': [
        { name: 'Orchard Road', lanes: 4, erp: true },
        { name: 'Bras Basah Road', lanes: 3, erp: false },
        { name: 'Victoria Street', lanes: 3, erp: false },
        { name: 'North Bridge Road', lanes: 3, erp: false },
        { name: 'South Bridge Road', lanes: 3, erp: false }
    ]
};

export const SingaporeHawkerCentres = [
    { name: 'Maxwell Food Centre', location: 'chinatown', famous: 'Chicken Rice' },
    { name: 'Lau Pa Sat', location: 'cbd', famous: 'Satay' },
    { name: 'Newton Food Centre', location: 'orchard', famous: 'Seafood' },
    { name: 'Old Airport Road', location: 'kallang', famous: 'Char Kway Teow' },
    { name: 'Tekka Centre', location: 'little-india', famous: 'Indian food' },
    { name: 'Chinatown Complex', location: 'chinatown', famous: 'Various' },
    { name: 'Tiong Bahru Market', location: 'tiong-bahru', famous: 'Chwee Kueh' },
    { name: 'Zion Riverside', location: 'river-valley', famous: 'Char Kway Teow' },
    { name: 'Punggol Coast Hawker Centre', location: 'punggol', famous: 'Hokkien Mee' }, // v4.219 opened 25 Jul 2025 (Kopitiam, 576-seater)
    { name: 'Ci Yuan Hawker Centre', location: 'hougang', famous: 'Social-enterprise affordable stalls' }, // v4.219 SEHC network
    { name: 'Buangkok Hawker Centre', location: 'hougang', famous: 'Social-enterprise affordable stalls' }
];

export const SingaporeRadioStations = {
    // v4.205: real Singapore-incorporated lineup (SP4825-era fabrications removed)
    '913': { name: 'ONE FM 91.3', frequency: '91.3 FM', genre: 'English Hits', dj: 'The Morning Show' },
    '938': { name: 'CNA938', frequency: '93.8 FM', genre: 'News/Talk', dj: 'Current Affairs' },
    '942': { name: 'Warna 942', frequency: '94.2 FM', genre: 'Malay Hits', dj: 'Pagi Di Radio' },
    '950': { name: 'CLASS 95', frequency: '95.0 FM', genre: 'English Classics', dj: 'Class 95 Morning' },
    '963': { name: '96.3 Hao FM', frequency: '96.3 FM', genre: 'Mandarin Hits', dj: '早安你好' },
    '968': { name: 'Vasantham 96.8', frequency: '96.8 FM', genre: 'Tamil Hits', dj: 'Vanakkam' },
    '987': { name: '987FM', frequency: '98.7 FM', genre: 'English Pop', dj: '987 Breakfast' },
    '920': { name: 'Kiss92', frequency: '92.0 FM', genre: 'Adult Contemporary', dj: 'The BIG Show' },
    '905': { name: 'GOLD 905', frequency: '90.5 FM', genre: 'Classic Hits', dj: 'Gold Classics' },
    '933': { name: 'YES 933', frequency: '93.3 FM', genre: 'Mandarin Pop', dj: '933 Breakfast' },
    '1003': { name: 'UFM100.3', frequency: '100.3 FM', genre: 'Mandarin/English', dj: 'U FM' },
    '897': { name: 'Ria 89.7', frequency: '89.7 FM', genre: 'Malay Hits', dj: 'Ria Morning' }
};

export const SingaporeMRTLines = {
    'NSL': { name: 'North South Line', color: 0xFF0000, stations: ['Jurong East', 'Bukit Batok', 'Clementi', 'Dover', 'Buona Vista', 'Commonwealth', 'Queenstown', 'Redhill', 'Tiong Bahru', 'Outram Park', 'Chinatown', 'City Hall', 'Raffles Place', 'Marina Bay', 'Marina South Pier'] },
    'EWL': { name: 'East West Line', color: 0x00FF00, stations: ['Pasir Ris', 'Tampines', 'Simei', 'Tanah Merah', 'Bedok', 'Kembangan', 'Eunos', 'Paya Lebar', 'Aljunied', 'Kallang', 'Lavender', 'Bugis', 'City Hall', 'Raffles Place', 'Tanjong Pagar', 'Outram Park', 'Tiong Bahru', 'Redhill', 'Queenstown', 'Commonwealth', 'Buona Vista', 'Dover', 'Clementi', 'Jurong East', 'Chinese Garden', 'Lakeside', 'Boon Lay', 'Pioneer', 'Joo Koon', 'Gul Circle', 'Tuas Crescent', 'Tuas West Road', 'Tuas Link'] },
    'CCL': { name: 'Circle Line', color: 0xFF9900, stations: ['Dhoby Ghaut', 'Bras Basah', 'Esplanade', 'Promenade', 'Nicoll Highway', 'Stadium', 'Mountbatten', 'Dakota', 'Paya Lebar', 'MacPherson', 'Tai Seng', 'Bartley', 'Serangoon', 'Lorong Chuan', 'Bishan', 'Marymount', 'Caldecott', 'Botanic Gardens', 'Farrer Road', 'Holland Village', 'Buona Vista', 'one-north', 'Kent Ridge', 'Haw Par Villa', 'Pasir Panjang', 'Labrador Park', 'Telok Blangah', 'HarbourFront', 'Keppel', 'Cantonment', 'Prince Edward Road'] }, // v4.205 Stage 6 loop closure opened 12 Jul 2026
    'NEL': { name: 'North East Line', color: 0x800080, stations: ['HarbourFront', 'Outram Park', 'Chinatown', 'Clarke Quay', 'Dhoby Ghaut', 'Little India', 'Farrer Park', 'Boon Keng', 'Potong Pasir', 'Woodleigh', 'Serangoon', 'Kovan', 'Hougang', 'Buangkok', 'Sengkang', 'Punggol'] },
    'DTL': { name: 'Downtown Line', color: 0x0000FF, stations: ['Bukit Panjang', 'Cashew', 'Hillview', 'Beauty World', 'King Albert Park', 'Sixth Avenue', 'Tan Kah Kee', 'Botanic Gardens', 'Stevens', 'Newton', 'Little India', 'Rochor', 'Bugis', 'Promenade', 'Bayfront', 'Downtown', 'Telok Ayer', 'Chinatown', 'Fort Canning', 'Bencoolen', 'Jalan Besar', 'Bendemeer', 'Geylang Bahru', 'Mattar', 'MacPherson', 'Ubi', 'Kaki Bukit', 'Bedok North', 'Bedok Reservoir', 'Tampines West', 'Tampines', 'Tampines East', 'Upper Changi', 'Expo', 'Xilin', 'Sungei Bedok'] }, // v4.205 DTL3e opened 26 Dec 2026
    'TEL': { name: 'Thomson-East Coast Line', color: 0x8B4513, stations: ['Woodlands North', 'Woodlands', 'Woodlands South', 'Springleaf', 'Lentor', 'Mayflower', 'Bright Hill', 'Upper Thomson', 'Caldecott', 'Stevens', 'Newton', 'Orchard Boulevard', 'Napier', 'Tanglin', 'Maxwell', 'Shenton Way', 'Marina Bay', 'Gardens by the Bay', 'Tanjong Rhu', 'Katong Park', 'Tanjong Katong', 'Marine Parade', 'Marine Terrace', 'Siglap', 'Bayshore', 'Bedok South', 'Sungei Bedok'] }, // v4.205 Stage 5 completed line 26 Dec 2026
    'RTS': { name: 'RTS Link (Singapore-Johor Bahru)', color: 0x0ea5e9, stations: ['Woodlands North', 'Bukit Chagar'] }, // opens Jan 2027
    'CRL': { name: 'Cross Island Line (Phase 1)', color: 0xC3F902, stations: ['Aviation Park', 'Loyang', 'Pasir Ris East', 'Pasir Ris', 'Tampines North', 'Defu', 'Hougang', 'Serangoon North', 'Tavistock', 'Ang Mo Kio', 'Teck Ghee', 'Bright Hill'] }, // v4.209 CR2-CR13, target 2030 (under construction)
    'JRL': { name: 'Jurong Region Line', color: 0x9DB2CE, stations: ['Choa Chu Kang', 'Tengah', 'Boon Lay', 'Gek Poh', 'Tawas', 'Tengah Plantation', 'Jurong East', 'Pandan Reservoir', 'Jurong Pier'] } // v4.209 anchor stations; Stage 1 mid-2028 (LTA Mar 2026)
};

export function getAreaInfo(areaName) {
    return SingaporeAreas[areaName] || null;
}

export function getLandmarkInfo(landmarkName) {
    return SingaporeLandmarks.find(l => l.name === landmarkName) || null;
}

export function getHawkerCentre(location) {
    return SingaporeHawkerCentres.find(h => h.location === location) || null;
}

export function getRadioStation(freq) {
    return SingaporeRadioStations[freq] || null;
}

export function getMRTLine(lineCode) {
    return SingaporeMRTLines[lineCode] || null;
}
