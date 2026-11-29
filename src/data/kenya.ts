// Reference data for the prototype.
// Counties + constituencies: the 47 counties and their constituencies.
// Wards: real for Nairobi; SAMPLE placeholders elsewhere. Polling centres: SAMPLE everywhere.
// Parties: a TEST list of Kenyan registered parties — replace with the official ORPP register feed in production.

export const CONSTITUENCIES: Record<string, string[]> = {
  "Mombasa": ["Changamwe", "Jomvu", "Kisauni", "Nyali", "Likoni", "Mvita"],
  "Kwale": ["Msambweni", "Lunga Lunga", "Matuga", "Kinango"],
  "Kilifi": ["Kilifi North", "Kilifi South", "Kaloleni", "Rabai", "Ganze", "Malindi", "Magarini"],
  "Tana River": ["Garsen", "Galole", "Bura"],
  "Lamu": ["Lamu East", "Lamu West"],
  "Taita Taveta": ["Taveta", "Wundanyi", "Mwatate", "Voi"],
  "Garissa": ["Garissa Township", "Balambala", "Lagdera", "Dadaab", "Fafi", "Ijara"],
  "Wajir": ["Wajir North", "Wajir East", "Tarbaj", "Wajir West", "Eldas", "Wajir South"],
  "Mandera": ["Mandera West", "Banissa", "Mandera North", "Mandera South", "Mandera East", "Lafey"],
  "Marsabit": ["Moyale", "North Horr", "Saku", "Laisamis"],
  "Isiolo": ["Isiolo North", "Isiolo South"],
  "Meru": ["Igembe South", "Igembe Central", "Igembe North", "Tigania West", "Tigania East", "North Imenti", "Buuri", "Central Imenti", "South Imenti"],
  "Tharaka-Nithi": ["Maara", "Chuka/Igambang'ombe", "Tharaka"],
  "Embu": ["Manyatta", "Runyenjes", "Mbeere South", "Mbeere North"],
  "Kitui": ["Mwingi North", "Mwingi West", "Mwingi Central", "Kitui West", "Kitui Rural", "Kitui Central", "Kitui East", "Kitui South"],
  "Machakos": ["Masinga", "Yatta", "Kangundo", "Matungulu", "Kathiani", "Mavoko", "Machakos Town", "Mwala"],
  "Makueni": ["Mbooni", "Kilome", "Kaiti", "Makueni", "Kibwezi West", "Kibwezi East"],
  "Nyandarua": ["Kinangop", "Kipipiri", "Ol Kalou", "Ol Joro Orok", "Ndaragwa"],
  "Nyeri": ["Tetu", "Kieni", "Mathira", "Othaya", "Mukurweini", "Nyeri Town"],
  "Kirinyaga": ["Mwea", "Gichugu", "Ndia", "Kirinyaga Central"],
  "Murang'a": ["Kangema", "Mathioya", "Kiharu", "Kigumo", "Maragwa", "Kandara", "Gatanga"],
  "Kiambu": ["Gatundu South", "Gatundu North", "Juja", "Thika Town", "Ruiru", "Githunguri", "Kiambu", "Kiambaa", "Kabete", "Kikuyu", "Limuru", "Lari"],
  "Turkana": ["Turkana North", "Turkana West", "Turkana Central", "Loima", "Turkana South", "Turkana East"],
  "West Pokot": ["Kapenguria", "Sigor", "Kacheliba", "Pokot South"],
  "Samburu": ["Samburu West", "Samburu North", "Samburu East"],
  "Trans Nzoia": ["Kwanza", "Endebess", "Saboti", "Kiminini", "Cherangany"],
  "Uasin Gishu": ["Soy", "Turbo", "Moiben", "Ainabkoi", "Kapseret", "Kesses"],
  "Elgeyo-Marakwet": ["Marakwet East", "Marakwet West", "Keiyo North", "Keiyo South"],
  "Nandi": ["Tinderet", "Aldai", "Nandi Hills", "Chesumei", "Emgwen", "Mosop"],
  "Baringo": ["Tiaty", "Baringo North", "Baringo Central", "Baringo South", "Mogotio", "Eldama Ravine"],
  "Laikipia": ["Laikipia West", "Laikipia East", "Laikipia North"],
  "Nakuru": ["Molo", "Njoro", "Naivasha", "Gilgil", "Kuresoi South", "Kuresoi North", "Subukia", "Rongai", "Bahati", "Nakuru Town West", "Nakuru Town East"],
  "Narok": ["Kilgoris", "Emurua Dikirr", "Narok North", "Narok East", "Narok South", "Narok West"],
  "Kajiado": ["Kajiado North", "Kajiado Central", "Kajiado East", "Kajiado West", "Kajiado South"],
  "Kericho": ["Kipkelion East", "Kipkelion West", "Ainamoi", "Bureti", "Belgut", "Sigowet/Soin"],
  "Bomet": ["Sotik", "Chepalungu", "Bomet East", "Bomet Central", "Konoin"],
  "Kakamega": ["Lugari", "Likuyani", "Malava", "Lurambi", "Navakholo", "Mumias West", "Mumias East", "Matungu", "Butere", "Khwisero", "Shinyalu", "Ikolomani"],
  "Vihiga": ["Vihiga", "Sabatia", "Hamisi", "Luanda", "Emuhaya"],
  "Bungoma": ["Mt. Elgon", "Sirisia", "Kabuchai", "Bumula", "Kanduyi", "Webuye East", "Webuye West", "Kimilili", "Tongaren"],
  "Busia": ["Teso North", "Teso South", "Nambale", "Matayos", "Butula", "Funyula", "Budalangi"],
  "Siaya": ["Ugenya", "Ugunja", "Alego Usonga", "Gem", "Bondo", "Rarieda"],
  "Kisumu": ["Kisumu East", "Kisumu West", "Kisumu Central", "Seme", "Nyando", "Muhoroni", "Nyakach"],
  "Homa Bay": ["Kasipul", "Kabondo Kasipul", "Karachuonyo", "Rangwe", "Homa Bay Town", "Ndhiwa", "Suba North", "Suba South"],
  "Migori": ["Rongo", "Awendo", "Suna East", "Suna West", "Uriri", "Nyatike", "Kuria West", "Kuria East"],
  "Kisii": ["Bonchari", "South Mugirango", "Bomachoge Borabu", "Bobasi", "Bomachoge Chache", "Nyaribari Masaba", "Nyaribari Chache", "Kitutu Chache North", "Kitutu Chache South"],
  "Nyamira": ["Kitutu Masaba", "West Mugirango", "North Mugirango", "Borabu"],
  "Nairobi": ["Westlands", "Dagoretti North", "Dagoretti South", "Langata", "Kibra", "Roysambu", "Kasarani", "Ruaraka", "Embakasi South", "Embakasi North", "Embakasi Central", "Embakasi East", "Embakasi West", "Makadara", "Kamukunji", "Starehe", "Mathare"],
};

export const COUNTIES = Object.keys(CONSTITUENCIES);

const NAIROBI_WARDS: Record<string, string[]> = {
  "Westlands": ["Kitisuru", "Parklands/Highridge", "Karura", "Kangemi", "Mountain View"],
  "Dagoretti North": ["Kilimani", "Kawangware", "Gatina", "Kileleshwa", "Kabiro"],
  "Dagoretti South": ["Mutu-ini", "Ngando", "Riruta", "Uthiru/Ruthimitu", "Waithaka"],
  "Langata": ["Karen", "Nairobi West", "Mugumo-ini", "South C", "Nyayo Highrise"],
  "Kibra": ["Laini Saba", "Lindi", "Makina", "Woodley/Kenyatta Golf Course", "Sarang'ombe"],
  "Roysambu": ["Githurai", "Kahawa West", "Zimmerman", "Roysambu", "Kahawa"],
  "Kasarani": ["Clay City", "Mwiki", "Kasarani", "Njiru", "Ruai"],
  "Ruaraka": ["Baba Dogo", "Utalii", "Mathare North", "Lucky Summer", "Korogocho"],
  "Embakasi South": ["Imara Daima", "Kwa Njenga", "Kwa Reuben", "Pipeline", "Kware"],
  "Embakasi North": ["Kariobangi North", "Dandora Area I", "Dandora Area II", "Dandora Area III", "Dandora Area IV"],
  "Embakasi Central": ["Kayole North", "Kayole Central", "Kayole South", "Komarock", "Matopeni/Spring Valley"],
  "Embakasi East": ["Upper Savannah", "Lower Savannah", "Embakasi", "Utawala", "Mihango"],
  "Embakasi West": ["Umoja I", "Umoja II", "Mowlem", "Kariobangi South"],
  "Makadara": ["Maringo/Hamza", "Viwandani", "Harambee", "Makongeni"],
  "Kamukunji": ["Pumwani", "Eastleigh North", "Eastleigh South", "Airbase", "California"],
  "Starehe": ["Nairobi Central", "Ngara", "Ziwani/Kariokor", "Pangani", "Landimawe", "Nairobi South"],
  "Mathare": ["Hospital", "Mabatini", "Huruma", "Ngei", "Mlango Kubwa", "Kiamaiko"],
};

export function wardsFor(constituency: string): string[] {
  if (!constituency) return [];
  return NAIROBI_WARDS[constituency] ?? ["A", "B", "C", "D"].map((x) => `${constituency} Ward ${x} (sample)`);
}

export function pollingCentresFor(ward: string): string[] {
  if (!ward) return [];
  const base = ward.replace(" (sample)", "");
  return [`${base} Primary School`, `${base} Secondary School`, `${base} Social Hall`, `${base} Chief's Camp`].map((p) => `${p} (sample)`);
}

export const KENYA_PARTIES = [
  "Agano Party",
  "Alliance for Real Change (ARC)",
  "Amani National Congress (ANC)",
  "Chama Cha Kazi (CCK)",
  "Chama Cha Mashinani (CCM)",
  "Chama Cha Uzalendo (CCU)",
  "Communist Party of Kenya (CPK)",
  "Democracy for Citizens Party (DCP)",
  "Democratic Action Party-Kenya (DAP-K)",
  "Democratic Party of Kenya (DP)",
  "Economic Freedom Party (EFP)",
  "Farmers Party",
  "Federal Party of Kenya (FPK)",
  "FORD-Asili",
  "FORD-Kenya",
  "FORD-People",
  "Grand Dream Development Party (GDDP)",
  "Green Congress of Kenya (GCK)",
  "Jubilee Party",
  "Justice and Freedom Party of Kenya",
  "Kenya African Democratic Union-Asili (KADU-Asili)",
  "Kenya African National Union (KANU)",
  "Kenya Patriots Party (KPP)",
  "Kenya Social Congress (KSC)",
  "Kenya Union Party (KUP)",
  "Labour Party of Kenya (LPK)",
  "Mabadiliko Party of Kenya",
  "Maendeleo Chap Chap Party (MCCP)",
  "Mazingira Green Party of Kenya",
  "Movement for Democracy and Growth (MDG)",
  "Muungano Party",
  "Narc-Kenya",
  "National Rainbow Coalition (NARC)",
  "National Reconstruction Alliance (NRA)",
  "Orange Democratic Movement (ODM)",
  "Pamoja African Alliance (PAA)",
  "Party of Democratic Unity (PDU)",
  "Party of Independent Candidates of Kenya (PICK)",
  "Party of National Unity (PNU)",
  "People's Democratic Party (PDP)",
  "People's Trust Party (PTP)",
  "Republican Liberty Party (RLP)",
  "Roots Party of Kenya",
  "Safina Party",
  "Shirikisho Party of Kenya (SPK)",
  "The Service Party (TSP)",
  "Third Way Alliance Kenya (TAK)",
  "Tujibebe Wakenya Party (TWP)",
  "Ubuntu People's Forum (UPF)",
  "United Democratic Alliance (UDA)",
  "United Democratic Movement (UDM)",
  "United Progressive Alliance (UPA)",
  "Usawa Kwa Wote Party",
  "Wiper Democratic Movement-Kenya (WDM-K)",
];

export const ETHNICITIES = [
  "Aweer (Boni)", "Bajuni", "Basuba", "Borana", "Burji", "Dasenach", "Dorobo", "El Molo", "Embu", "Endorois",
  "Gabbra", "Gosha", "Ilchamus (Njemps)", "Isaaq", "Kalenjin", "Kalenjin - Keiyo", "Kalenjin - Kipsigis",
  "Kalenjin - Marakwet", "Kalenjin - Nandi", "Kalenjin - Pokot", "Kalenjin - Sabaot", "Kalenjin - Terik",
  "Kalenjin - Tugen", "Kamba", "Kenyan Arab", "Kenyan Asian", "Kenyan European", "Kikuyu", "Kisii (Gusii)",
  "Konso", "Kuria", "Luhya", "Luhya - Bukusu", "Luhya - Idakho", "Luhya - Isukha", "Luhya - Kabras",
  "Luhya - Khayo", "Luhya - Marachi", "Luhya - Maragoli", "Luhya - Marama", "Luhya - Samia", "Luhya - Tachoni",
  "Luhya - Tiriki", "Luhya - Wanga", "Luo", "Maasai", "Makonde", "Malakote (Ilwana)", "Mbeere", "Meru",
  "Mijikenda", "Mijikenda - Chonyi", "Mijikenda - Digo", "Mijikenda - Duruma", "Mijikenda - Giriama",
  "Mijikenda - Jibana", "Mijikenda - Kambe", "Mijikenda - Kauma", "Mijikenda - Rabai", "Mijikenda - Ribe",
  "Nubi", "Ogiek", "Orma", "Pokomo", "Rendille", "Sakuye", "Samburu", "Sengwer", "Somali", "Suba", "Swahili",
  "Taita", "Taveta", "Teso", "Tharaka", "Turkana", "Waata", "Yaaku",
  "Other", "Prefer not to say",
];

export const GENDERS = ["Male", "Female", "Intersex"];
export const RELIGIONS = ["Christian", "Muslim", "Hindu", "Traditionalist", "No religion", "Other", "Prefer not to say"];
