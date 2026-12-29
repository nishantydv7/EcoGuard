// One-based references follow the local source list. Position sources are not biodiversity evidence.
const source=(title,publisher,url,date=null,kind='agency')=>({title,publisher,url,date,kind,checked:'2026-12-28'});
const geo=page=>source('Place coordinates only','Wikipedia · GeoHack','https://en.wikipedia.org/wiki/'+page);
const station=code=>source('Water monitoring register · '+code,'Water Quality Monitoring Network','https://ospcbwebsite.orsac.in/admin/data/ckeditor/images/200520261992688047_WQMN_list.pdf');
const status=source('Spot-billed pelican · global category','State of India’s Birds','https://stateofindiasbirds.in/species/2025/pas-spbpel1/','2025 edition','research');
const pelican=['fauna','Spot-billed pelican · Pelecanus philippensis','The 2025 factsheet lists this wetland bird as Near Threatened globally. That is not a local population estimate. The assessment date is not given here.',5,'Global context'];
const unknown='Access unknown';
const check='Check entry with the lake authority. The map point is a water monitoring location, not a public gate.';
const park=['Urban Nature Spot','Tourist Destination'];
const wet=['Ecological Site'];
const local=['Local Nature Spot'];
function site(id,name,category,area,position,badges,summary,habitat,action,sources,notes,access=unknown,visit=check,accessSource){
  const evidence=['history','flora','challenges'].map((key,i)=>{
    const [,title,text,ref]=notes.find(n=>n[0]===key);
    return {topic:['story','value','challenge'][i],text:title+'. '+text,references:[ref]};
  });
  return {city:'Bengaluru',id,name,category,area,position,badges,summary,habitat,action,sources,notes,
    observations:[],wildlife:notes.find(n=>n[0]==='fauna')[2],evidence,access,visit,accessSource,locationSource:1,current:null};
}
export const bengaluru=[
  site('lalbagh','Lalbagh Botanical Garden','Park','South',[12.95,77.59],park,
    'Lalbagh is known for its glasshouse and a living collection assembled from many parts of the world.',
    'The lakeshore, mature tree canopy and cultivated beds offer very different conditions for wildlife.',
    'Stay off planted beds. Leave flowers, fruit and seeds in the collection.',[
      geo('Lal_Bagh'),source('Garden history and visitor information','Karnataka Tourism','https://karnatakatourism.org/en/attractions/lalbagh-botanical-garden/'),
      source('Lal Bagh bird walk','Ataavi','https://www.ataavi.org/event/bird-walk-at-lal-bagh-bengaluru/',null,'project'),
      source('Walkers report litter in the garden','Green Minute','https://greenminute.in/2026/05/26/stop-littering-lalbagh-it-is-our-lung-space-heritage-walkers-clarion-call-to-visitors/','2026-05-26','reporting')
    ],[
      ['flora','Kapok · Ceiba pentandra','The garden’s white silk cotton tree is part of a cultivated collection. An old specimen shows what can grow here, not necessarily what grew here before the garden.',2],
      ['fauna','From canopy to water','Ataavi’s walk notes list purple sunbirds and white-throated kingfishers. Look for feeding activity around flowers and for hunting perches overlooking open ground or water.',3],
      ['history','A royal garden','Hyder Ali began the garden around 1760. Tipu Sultan expanded its collection with plants brought from outside India.',2],
      ['history','A public collection','The glasshouse and seasonal flower shows brought the collection to a wider audience. The bonsai garden shows how cultivation can change the form of trees.',2],
      ['challenges','Litter around visitor areas','Walkers reported discarded waste despite bins in May 2026. Their account is not a survey of the whole garden.',4]
    ],'Public Access','Use the public garden entrances. Check current admission and flower-show arrangements.',2),
  site('cubbon','Cubbon Park','Park','Central',[12.975,77.59333333],park,
    'Avenues of mature trees connect lawns, ponds and public buildings in the centre of Bengaluru.',
    'The park combines tall canopy with bamboo, rocks and small areas of open water.',
    'Keep to the paths and leave food scraps out of reach of birds.',[
      geo('Cubbon_Park'),source('Park history, trees and access','Karnataka Tourism','https://karnatakatourism.org/en/attractions/cubbon-park/'),
      source('Avian fauna of Cubbon Park','Devaraju and colleagues','https://arcjournals.org/pdfs/ijres/v2-i5/3.pdf#page=3','2016','research'),
      source('Walkers describe park litter','Bangalore Mirror','https://bangaloremirror.indiatimes.com/bangalore/civic/neighbourhood-monitor-cubbon-parks-green-charm-drowns-in-piles-of-litter/articleshow/125237414.cms','2025-11-11','reporting')
    ],[
      ['flora','Silver oak · Grevillea robusta','Silver oaks and avenues of Java figs are part of the planted canopy. Bamboo groves and lotus ponds add lower layers of vegetation.',2],
      ['fauna','A six-month bird survey','Researchers recorded 34 bird species between November 2015 and April 2016. Common sightings included rose-ringed parakeets in the park and waterbirds such as little egrets.',3],
      ['history','Making space for a park','Established in 1870, the park developed around avenues and public institutions rather than as a remnant of undisturbed forest.',2],
      ['history','A changing streetscape','The State Central Library became a landmark among the trees. Restrictions on motor traffic now give walkers more room on designated roads.',2],
      ['challenges','Visitor waste','In November 2025 walkers reported litter and gaps in bin provision. This was a local account, not a measured trend.',4]
    ],'Public Access','Pedestrian access and vehicle restrictions differ. Follow posted road closures.',2),
  site('sankey','Sankey Tank','Lake','Malleshwaram',[13.008775,77.574124],local,
    'A nineteenth-century drinking-water tank with a tree-lined shore used by waterbirds.',
    'The catchment extends well beyond the water. Soil and vegetation uphill affect what flows into the tank.',
    'Watch birds from the path. Keep away from shoreline vegetation and resting birds.',[
      station(3594),source('Sankey Tank · ecological assessment and field lists','IISc · ETR 74','https://wgbis.ces.iisc.ac.in/energy/water/paper/ETR74/ecological.html','2015','research')
    ],[
      ['flora','Peepal · Ficus religiosa','The survey lists peepal and fishtail palm (Caryota urens). Trees along the bank help hold soil in place and provide cover above the wetland.',2],
      ['fauna','Little cormorant and rose-ringed parakeet','Both birds appeared in a short survey on 20 August 2004. The diving cormorant and tree-using parakeet illustrate why open water and the canopy both matter.',2],
      ['history','Water for nearby neighbourhoods','The tank was built in 1882 to meet local drinking-water demand. Its water supply depended on a much larger drainage area.',2],
      ['history','A record of the catchment','The report preserves a 1992 catchment checklist separately from a shorter 2004 visit. Counts from the two lists cannot establish a decline.',2],
      ['challenges','Bank erosion risk','Researchers warned that proposed construction and tree loss could increase erosion and silt inflow. The assessment did not establish that the proposed works occurred.',2]
    ]),
  site('ulsoor','Ulsoor Lake','Lake','Halasuru',[12.98147222,77.61921389],local,
    'Also known as Halasuru Lake, this island-dotted water body is best seen from the public lakeside walk.',
    'Shaded banks, islands and open water form distinct feeding and resting areas.',
    'Stay on the lakeside walk. Report dead fish without handling them.',[
      geo('Ulsoor_Lake'),source('Halasuru Lake and its promenade','Incredible India','https://www.incredibleindia.gov.in/en/karnataka/bengaluru/ulsoor-lake'),
      source('Fish mortality investigation','CPCB','https://www.cpcb.nic.in/openpdffile.php?id=UmVwb3J0RmlsZXMvNDA4XzE0OTU3MTM4ODRfbWVkaWFwaG90bzgxNzIucGRm#page=1','2016'),
      source('Floating vegetation at Ulsoor','Times of India','https://timesofindia.indiatimes.com/city/bengaluru/ulsoor-lake-covered-in-carpet-of-water-hyacinth/articleshow/64377833.cms','2018-05-30','reporting')
    ],[
      ['flora','Invasive water hyacinth','A 2018 report described floating mats reaching from the bank towards an island. Dense mats shade the water beneath them and limit light for submerged plants.',4],
      ['fauna','Kingfishers on the shore','The tourism account describes kingfishers along the lake. A perch above open water gives a hunting bird a view of prey below the surface.',2],
      ['history','A reshaped lake','Incredible India credits commissioner Lewin Bowring with shaping the modern lake. The account does not establish a precise date for the original basin.',2],
      ['history','Water from the streets','CPCB documented two storm drains carrying rainwater to the lake. The drainage network connects changes in surrounding streets to this island landscape.',3],
      ['challenges','Fish mortality','CPCB investigated thousands of dead fish reported on 7 March 2016. This was a dated incident, not a statement about water quality today.',3],
      ['challenges','Floating plant cover','A May 2018 report described extensive water hyacinth. It did not measure cover in later years.',4]
    ],'Public Access','Access refers to the lakeside sidewalk, not the islands or water.',2),
  site('jakkur','Jakkur Lake','Wetland','Jakkur',[13.089447,77.610713],wet,
    'A village tank became a case study in combining a treatment plant with a constructed wetland.',
    'Water passes through planted shallows and an algal pond before entering the lake.',
    'Stay outside treatment cells. View roosting birds from a distance.',[
      station(3627),source('Integrated wetlands · Jakkur','IISc · ETR 76','https://wgbis.ces.iisc.ac.in/energy/water/paper/ETR76/sec4.html','2014','research'),
      source('Wetland plant communities','IISc','https://wgbis.ces.iisc.ac.in/energy/water/paper/Jakkur%20lake/result.html',null,'research'),
      source('Benefits of restoring urban lakes','Jamwal and colleagues','https://niva.brage.unit.no/niva-xmlui/bitstream/handle/11250/3155674/05092023JamwalP-Lake%2Bwater%2Bquality-EMAS.pdf?isAllowed=y&sequence=2#page=18','2023-10-12','research'),
      source('Jakkur rejuvenation','NIUA · Best Practices Compendium','https://niua.in/csc/assets/pdf/key-documents/Best-Practices-Compendium-full-version.pdf#page=72','2024')
    ],[
      ['flora','Cattails and sedges','IISc recorded Typha and Cyperus in the wetland. Stems slow the flow of water while roots provide surfaces where microbes can process nutrients.',3],
      ['fauna','Fish-eating pelicans','Researchers described a large pelican roost at Jakkur. A roost is a place to rest together, not evidence that birds also breed there.',4],
      ['history','A village reservoir','The tank was constructed to supply Jakkur village with water for domestic use and irrigation. Land around it shifted from farming towards urban uses.',2],
      ['history','A wetland treatment system','Government restoration between 2009 and 2011 preceded further community work. The project linked wastewater treatment with the lake landscape.',5],
      ['challenges','Nutrient inputs','The study described a treatment upgrade after 2017 that improved dissolved oxygen without cutting nutrient supply. Oxygen alone did not show how much nutrient pollution entered the lake.',4]
    ]),
  site('madiwala','Madiwala Lake','Lake','BTM Layout',[12.908694,77.616427],wet,
    'A large south Bengaluru tank with a wooded island and records of spot-billed pelicans fishing together.',
    'Monsoon runoff from a broad catchment feeds open water beside the wooded island.',
    'Observe from permitted banks. Do not approach the island or feed fishing birds.',[
      station(3589),source('Lake catchment and land use','IISc · ETR 25','https://wgbis.ces.iisc.ac.in/biodiversity/pubs/ETR/ETR25/Malvikaa_TR_220706.pdf#page=65','2006 fieldwork','research'),
      source('Pelicans at Madiwala','The New Indian Express','https://www.newindianexpress.com/cities/bengaluru/2014/Dec/03/exotic-pelicans-flock-to-madiwala-689684.html','2014-12-03','reporting'),
      source('Desilting proposal','The New Indian Express','https://www.newindianexpress.com/cities/bengaluru/2025/Jun/13/rs-40-crore-proposal-mooted-to-desilt-bengalurus-madiwala-lake','2025-06-13','reporting'),status
    ],[
      ['flora','Wooded island','A 2014 account describes bamboo, mahogany and subabul on the island. Branches above water offer resting places away from activity on the bank.',3],
      ['fauna','Spot-billed pelicans','A December 2014 report described groups of spot-billed pelicans searching for fish over the lake. This seasonal observation is not a current census.',3],pelican,
      ['history','A monsoon-fed tank','IISc described a catchment extending into the Hulimavu valley. Water collected during the monsoon helped recharge groundwater in the surrounding area.',2],
      ['history','A working lake','The 2025 account records fishing livelihoods alongside the municipal interest in flood storage. Changes to the lake bed matter to both.',4],
      ['challenges','Silt during heavy rain','In June 2025 a local fisher reported silt and sewage entering during rain. Officials described a desilting proposal, not completed work.',4]
    ]),
  site('bellandur','Bellandur Lake','Lake','Bellandur',[12.935903,77.670072],wet,
    'A large lake in the Koramangala–Challaghatta drainage system, remembered for winter duck gatherings and later investigated for pollution.',
    'Open water and dense floating vegetation support very different conditions for feeding birds and aquatic organisms.',
    'Avoid foam, waste and the water’s edge. Report smoke from a safe distance without approaching it.',[
      station(3602),source('Bellandur lake fire investigation','IISc · ETR 116','https://wgbis.ces.iisc.ac.in/biodiversity/pubs/ETR/ETR116/ETR116.pdf#page=130','2017','research'),
      source('Ornithologists recall the lake','The New Indian Express','https://www.newindianexpress.com/amp/story/bengaluru/2018/Jan/28/bellandur-lake--once-a-birders-paradise-1764774.html','2018-01-28','reporting'),
      source('Lakes in the KC valley','IISc · ETR 116','https://wgbis.ces.iisc.ac.in/biodiversity/pubs/ETR/ETR116/ETR116.pdf#page=40','2017','research')
    ],[
      ['flora','Water hyacinth and alligator weed','IISc linked excessive nitrogen and phosphorus inputs to the spread of floating plants including invasive water hyacinth (Eichhornia crassipes). Dense growth can shade the water below.',2],
      ['fauna','Northern shoveler · Spatula clypeata','Birdwatchers recalled migratory ducks including northern shovelers. The broad bill filters small food particles from shallow water. Historical visits do not establish present numbers.',3],
      ['history','Downstream in a lake chain','Bellandur and Varthur sit downstream in the KC valley lake system. This position connects the lake to runoff and wastewater from a wide urban area.',4],
      ['history','A winter gathering place','In 2018 ornithologists recalled much larger winter gatherings of ducks in earlier decades. These recollections are not a standardized annual survey.',3],
      ['challenges','Fire at the southern edge','IISc investigated a fire on 16 February 2017 and described dry plant debris and solid waste at the site. The findings apply to that event.',2],
      ['challenges','Excess nutrients','The 2017 investigation documented nutrient-rich sewage and extensive plant growth. It is not a current water test.',2]
    ]),
  site('hebbal','Hebbal Lake','Wetland','Hebbal',[13.048774,77.587205],wet,
    'Four bird islands and a separate wetland are important parts of this northern lake beyond the visible stretch of open water.',
    'A bund, shallow wetland, islands and open water form a connected habitat.',
    'Keep well away from bird islands. Call a trained rescuer rather than trying to catch an injured bird.',[
      station(3625),source('Hebbal Lake · rejuvenation plan','CDD Society','https://cddindia.org/wp-content/uploads/2023/10/preparation-of-rejuvenation-plans-for-5-Bengaluru-lakes.pdf#page=8','2023 archive','project'),
      source('Release of a rescued pelican','Bangalore Mirror','https://bangaloremirror.indiatimes.com/bangalore/others/injured-pelican-gets-second-chance-at-life/articleshow/111995542.cms','2024-07-25','reporting'),
      source('Wetland and proposed interventions','CDD Society','https://cddindia.org/wp-content/uploads/preparation-of-rejuvenation-plans-for-5-Bengaluru-lakes.pdf#page=8',null,'project'),status
    ],[
      ['flora','Floating mats','The planning survey distinguished water hyacinth in the wetland from open lake water. Dense floating leaves can intercept sunlight before it reaches submerged vegetation.',2],
      ['fauna','A pelican release','In July 2024 rescuers described releasing a treated spot-billed pelican at Hebbal. The release documents one bird, not a breeding colony.',3],pelican,
      ['history','Rejuvenation and recreation','The project account dates lake rejuvenation under an Indo-Norwegian scheme to 2003. A recreational initiative followed in 2006.',2],
      ['history','Planning for the margins','Later proposals focused on water movement through the wetland and suitable native vegetation. A recommendation is not evidence of installation.',4],
      ['challenges','Invasive plant spread','The archived plan described excessive water hyacinth growth spreading from the wetland towards the lake. The survey did not establish its extent today.',2]
    ]),
  site('puttenahalli','Puttenahalli Lake','Lake','JP Nagar, Phase 7',[12.89065833,77.58667222],local,
    'The JP Nagar lake is known for community stewardship and floating plant platforms. It is not the similarly named lake in Yelahanka.',
    'Vegetated islands and planted floating platforms sit alongside open water and a managed wetland.',
    'Leave floating platforms undisturbed. Ask the lake trust about supervised monitoring.',[
      geo('Puttenahalli_Lake_(JP_Nagar)'),source('Lake restoration timeline','Puttenahalli Neighbourhood Lake Improvement Trust','https://www.puttenahallilake.in/about','2010–2021 events','project'),
      source('Birds and fauna','PNLIT','https://www.puttenahallilake.in/fauna',null,'project'),
      source('Trees and flora','PNLIT','https://www.puttenahallilake.in/flora-and-fauna',null,'project')
    ],[
      ['flora','Native trees and understory','PNLIT describes planting native trees alongside fruit trees, shrubs and climbers to attract wildlife. These plants offer food and shelter at different heights. The collection is planted, not a survey of the original vegetation.',4],
      ['flora','Plants on floating platforms','In 2016 the trust introduced a floating island prototype. Plants take up dissolved nutrients as they grow, so the platform acts as a living filter rather than simply an ornament.',2],
      ['fauna','Resident and migratory birds','The trust lists little cormorants, bronze-winged jacanas and garganey among resident and migratory birds. Its records combine many years of observation rather than a single count.',3],
      ['history','Neighbourhood stewardship','Residents registered the lake improvement trust in June 2010. An agreement in 2015 brought treated water from a nearby residential complex to the lake.',2],
      ['history','Repairing the inlet','The trust records drain repairs, desilting and work on a biofiltration chamber in 2021. These addressed incoming water as well as sediment already in the lake.',2],
      ['challenges','Sewage and fish deaths','The trust reported a sewage inflow in March 2018 followed by fish deaths. Later repairs make this a historical incident, not a current warning.',2]
    ],unknown,'Check visiting arrangements with PNLIT. This is the JP Nagar site, not Yelahanka.',2),
  site('turahalli','Turahalli Forest','Forest','Off Kanakapura Road',[12.8816831,77.5249823],wet,
    'A rocky woodland on the city’s southern edge. The reserved forest and the visitor tree park have different access rules.',
    'Wild figs and rocky outcrops create a mosaic of canopy, shade and exposed ground.',
    'Respect forest fencing. Use only designated visitor areas and do not light fires.',[
      geo('Turahalli_Forest'),source('Turahalli as a living laboratory','WRI India','https://wri-india.org/perspectives/turahalli-speaks-celebrating-bengalurus-last-surviving-forest','2025-09-12','research'),
      source('Forest fencing and restricted entry','Times of India','https://timesofindia.indiatimes.com/city/bengaluru/turahalli-forest-gets-a-fence-to-ward-off-encroachers/articleshow/69031675.cms','2019','reporting'),
      source('Tree park and reserve boundaries','Bangalore Mirror','https://bangaloremirror.indiatimes.com/bangalore/others/welcome-to-the-tree-park-stay-off-main-forest/articleshow/69624980.cms','2019-06-03','reporting')
    ],[
      ['flora','Wild figs','WRI described wild fig trees among the rocky outcrops. A fruiting fig offers food to wildlife above the forest floor, while its canopy shades the ground.',2],
      ['fauna','Rufous treepie · Dendrocitta vagabunda','WRI identified the forest as nesting habitat for the rufous treepie. Nesting means the woodland provides more than a temporary feeding stop.',2],
      ['history','Separating recreation from the reserve','In 2019 the Forest Department described directing visitors towards the tree park rather than opening the main forest to unrestricted recreation.',4],
      ['history','An outdoor classroom','In 2025 a guided learning event used the rocky landscape to explore geological history and biodiversity. Organised access does not imply general entry.',2],
      ['challenges','Encroachment and fire risk','In 2019 forest officials described new fencing as protection against trespass, tree cutting and human-induced fires. These were management concerns, not a count of fires.',3]
    ],'Restricted Access','Do not enter the reserve without Forest Department authorization. Confirm tree park access separately.',3)
];
