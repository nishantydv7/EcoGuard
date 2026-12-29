// Reviewed paraphrases. Numeric references use each resource's existing source order.
// Context and folklore are deliberately excluded from site-level generation.
import {documents} from './sanjayDocuments.js';

const source=(title,publisher,url,date=null,kind='agency')=>({title,publisher,url,date,kind,checked:'2026-12-27'});
const extra={
  sparrow:source('State bird of Delhi','Delhi Wildlife Wing','https://eforest.delhi.gov.in/wildlife/state-bird.html'),
  shores:source('Nutrient pollution and shoreline surveys at Hauz Khas','Down To Earth','https://www.downtoearth.org.in/water/nutrient-pollution-is-one-of-the-greatest-emerging-threats-to-urban-freshwater-ecosystems-delhis-hauz-khas-lake-exemplifies-this',null,'reporting'),
  meander:source('Bhalswa Lake','Delhi Tourism','https://delhitourism.gov.in/dt/explore_the_city/bhalswa_lake.html'),
  tank:source('Hauz Shamsi · central pavilion and foundation story','IGNCA · monument inventory','https://ignca.gov.in/Asi_data/87960.pdf#page=146'),
  seeds:source('Reviving History · project account','SEEDS','https://www.seedsindia.org/images/reports/SEEDSAnnualReport-2023-24.pdf#page=31','2023–24','project'),
  islands:source('Shamsi Talab · wetland and floating islands','SEEDS','https://www.seedsindia.org/reports/SEEDS-Annual-Report2024-2025.pdf#page=34','2024–25','project'),
  sanjayNews:source('Revival plan for Sanjay Lake','The New Indian Express','https://www.newindianexpress.com/states/delhi/2026/Jun/26/delhi-l-g-orders-dda-to-revive-sanjay-lake','2026-06-26','reporting'),
  pochard:source('Common Pochard · India factsheet, CC BY','State of India’s Birds','https://stateofindiasbirds.in/species/compoc/','2023 assessment · 2025 update','research'),
  trees:source('Delhi’s Forest at a Glance · botanical names','Delhi Forest Department','https://forest.delhi.gov.in/sites/default/files/Forest/generic_multiple_files/delhi_s_forest_at_a_glance.pdf#page=148','2022'),
  ridge:source('Plants of the Northern Aravalli Range · mammal surveys','Delhi Forest Department','https://forest.delhi.gov.in/sites/default/files/Forest/generic_multiple_files/plants_of_the_northern_aravalli_range_in_delhi_1.pdf#page=15'),
  mesquite:source('Northern Aravalli Range · invasive species','Delhi Forest Department','https://forest.delhi.gov.in/sites/default/files/generic_multiple_files/plants_of_the_northern_aravalli_range_in_delhi.pdf#page=191'),
  flood:source('Historical flooding of the Yamuna','Delhi Irrigation and Flood Control','https://ifc.delhi.gov.in/ifc/flood-problem-due-river-yamuna'),
  fish:source('Riverine fisheries · nine Yamuna sampling sites','ICAR–CIFRI','https://www.cifri.res.in/AR/Annual%20Report%202024.pdf#page=48','2024','research'),
  weed:source('Study on Yamuna Frothing in Delhi · aquatic vegetation','Delhi Environment Department','https://environment.delhi.gov.in/sites/default/files/environment/universal/study_on_yamuna_frothing_in_delhi_final_file_17-12-25.pdf#page=111','2025'),
  brochure:source('Asita East · restored floodplain','Delhi Lieutenant Governor’s Secretariat','https://lg.delhi.gov.in/sites/default/files/publication/asita_east_brochure_scanned.pdf#page=2'),
  opening:source('Asita East inauguration · DDA press archive','Millennium Post','https://www.dda.gov.in/sites/default/files/tender/DDA_PRESS_CLIPPINGS%2808-09-2022%29.pdf#page=5','2022-09-08','reporting'),
  reclaim:source('Yamuna Biodiversity Park · the journey','DDA','https://www.dda.gov.in/sites/default/files/Landescape/3.1_Article_Yamuna%20Biodiversity%20Park.pdf#page=4'),
  marsh:source('Wetlands and the nature reserve','Delhi Biodiversity Foundation','https://delhibiodiversityparks.org/yamuna-biodiversity-park-02.html'),
  duac:documents.find(d=>d.id==='sl-duac'),
  study:{...documents.find(d=>d.id==='sl-study'),kind:'research'}
};

// topic, heading, passage, attribution, optional non-site scope
const notes={
  sanjay:[
    ['flora','Wooded margins','A June 2026 report listed neem, arjun and pilkhan around the lake. These are records of shoreline trees, distinct from the additional native planting proposed at the time.','sanjayNews'],
    ['flora','Arjun · Terminalia arjuna','The Delhi Forest Department pairs the local name arjun with Terminalia arjuna. The regional checklist identifies the tree; the local report above documents it here.','trees','Delhi reference'],
    ['fauna','Open water and shallows','The wetland inventory lists painted stork, common pochard and river lapwing. The list records use of this wetland, not the number of birds present in any season.','inventory'],
    ['fauna','Common pochard · Aythya ferina','State of India’s Birds classifies this duck as a winter migrant and a high conservation priority in India (2023). Its 2025 update shows a declining national trend. The factsheet lists Vulnerable globally without a global assessment date; neither rating measures abundance here.','pochard','India and global context'],
    ['history','From a low point to a public park','Rain once pooled in low ground between Trilokpuri and Mayur Vihar. DDA developed the park during the 1970s. The Delhi Urban Art Commission dates its opening to 1982 and describes a much larger wooded landscape around the water.','duac'],
    ['history','A changing catchment','A 2009 account describes diversion of drains that once supplied runoff. The lake’s history is therefore also a history of changes to drainage beyond its banks.',2],
    ['challenges','Oxygen loss','The 2009 study linked sewage inflows with oxygen depletion. It does not measure the lake today.',2],
    ['challenges','Water quality sampling','A January 2020 study suggested that sewage and industrial discharges may have affected water chemistry. The analysis did not prove causation.','study'],
    ['challenges','Reported fish mortality','A June 2026 news report described a fish die-off and a proposed revival programme. The report alone cannot establish the cause or a recurring pattern.','sanjayNews']
  ],
  'hauz-khas':[
    ['flora','Grasses and wetland ferns','A shoreline account identified Bermuda grass (Cynodon dactylon) and dwarf water clover (Marsilea minuta) among frequently encountered plants. These are bank observations, not a list of species planted on the floating beds.','shores'],
    ['flora','Floating wetlands','The restoration used floating planting beds as biological treatment surfaces. A plant’s presence on a bank is not evidence of pollutant removal; the treatment design depends on contact between water and planted surfaces.',4],
    ['fauna','Waterbirds at the reservoir','The bird assemblage reported at Hauz Khas includes northern shoveler, spot-billed duck and black-winged stilt. The account describes both seasonal and resident birds, without a census for each group.','shores'],
    ['history','Water for Siri','Delhi Tourism links the royal reservoir to the supply of water for Siri under Alauddin Khalji. The name combines the words for a tank and for royalty. The accounts differ on exact chronology, so a single construction year is not assigned.',2],
    ['history','A second use for the water surface','Centuries later the reservoir became a site for biological treatment. The 2022 case study describes planted floating wetlands introduced in response to wastewater entering the lake.',4],
    ['challenges','Nutrient loading and odour','The restoration case study links wastewater inputs with algal growth and unpleasant odours. It does not establish present nutrient levels.',4]
  ],
  bhalswa:[
    ['flora','Wetland margins','The 2019 committee documented a modified shoreline and accumulated waste. Its account does not identify plants along the waterline. A survey separating submerged, emergent and bank vegetation is needed before assigning plant names or native status here.',2],
    ['fauna','Seasonal waterbirds','The committee describes a wetland used by migratory waterbirds. A seasonal visitor may use the lake for only part of its annual cycle; this is not evidence of breeding.',2],
    ['fauna','Bird groups','Delhi Tourism names storks, cranes and waterfowl at the lake. These are broad groups, not species identifications or estimates of local abundance.','meander'],
    ['history','A river bend left behind','Delhi Tourism traces the horseshoe basin to a former meander of the Yamuna. When the main channel shifted, a curved section of water remained apart from the river. The shore later acquired recreation and sports facilities.','meander'],
    ['history','From inspection to a clean-up','The committee recorded shoreline waste in 2019. In March 2022 a report announced the start of a Delhi Jal Board clean-up. A project announcement and an ecological recovery survey answer different questions.',3],
    ['challenges','Shoreline waste','The 2019 committee recorded rubbish at the water’s edge. The observation predates later clean-up work.',2]
  ],
  'neela-hauz':[
    ['flora','Roots as treatment surfaces','In the constructed wetland, water moves through spaces in sand and sediment around roots. Microbes attached to roots and grains encounter different oxygen conditions, allowing several pathways of waste breakdown within a single bed.',2],
    ['flora','Native planting','The foundation reports a community planting of native species at the inauguration. A planting record describes an intervention, not survival or present canopy composition.',2],
    ['fauna','Small branded swift · Pelopidas mathias','A butterfly count recorded Pelopidas mathias at Neela Hauz on 13 September 2020. This establishes a dated observation, not a breeding population.','swift'],
    ['fauna','Plain tiger · Danaus chrysippus','Danaus chrysippus was also recorded during the September 2020 butterfly count. Adult observations do not identify which plants were used by caterpillars.','tiger'],
    ['history','A hollow fed by the Ridge','Runoff from surrounding forests collected in a depression once used for drinking water. Waste filling and construction of the Aruna Asaf Ali bridge reduced the remaining basin.',2],
    ['history','Turning the inlet into a filter','Desilting reshaped the lake and excavated material was used for landscaping. A constructed wetland was added along the incoming wastewater route. The foundation dates the park inauguration to 11 November 2016.',2],
    ['challenges','Sewage inflows before restoration','The foundation describes untreated sewage entering the depression before treatment works. The historical account is not a current water test.',2],
    ['challenges','Loss of basin space','The park account describes waste filling during bridge construction. It does not date each dumping event.',2]
  ],
  shamsi:[
    ['flora','Invasive vegetation and flow','The SEEDS project team reported that invasive plants obstructed water movement and affected groundwater recharge. The report does not identify the plants by species, so no particular invader is assumed.','islands'],
    ['flora','Planted wetland surfaces','SEEDS describes constructed wetlands and floating planted islands. These are managed habitats created during restoration, not proof that the original plant community has returned.','islands'],
    ['fauna','Introduced fish and returning birds','The project team reported introducing fish to manage algae and mosquitoes, and noted birds returning. It did not supply species-level monitoring in this account. Introduced fish cannot be classified as native from this evidence.','islands'],
    ['history','A Sultanate reservoir','The monument inventory dates the tank to 1229–30 under Iltutmish. Its pavilion and overflow outlet, known as Jharna, connect a medieval water supply to the ceremonial landscape of Mehrauli.','tank'],
    ['history','Rebuilding a wetland','SEEDS traces the recent restoration initiative to 2021. Alongside waste clearance, the project combined constructed wetlands with floating islands and aeration. The account comes from the implementing organisation.','islands'],
    ['history','Water as public heritage','In December 2023 the Ministry of Jal Shakti held Jal Itihas Utsav at the tank, bringing attention to the relationship between historic waterworks and community life.',2],
    ['folklore','The horse’s hoofprint','A foundation legend recorded in the monument inventory says that Iltutmish saw the Prophet on horseback in a dream and later found a hoofprint marking the site. This is an attributed tradition, not archaeological evidence.','tank','Folklore'],
    ['challenges','Catchment loss','Reporting in 2017 described a shrinking drainage area, dumping and sewage discharge. The account predates the later restoration programme.',3],
    ['challenges','Household waste','The project team reported difficulty preventing household rubbish from entering the site during restoration. This is a project observation, not a claim about every visitor.','seeds']
  ],
  asita:[
    ['flora','Floodplain planting','The project brochure distinguishes tree planting from riverine grasses. These layers occupy different heights above the ground and create a more varied physical habitat than a continuous lawn.','brochure'],
    ['flora','What inspectors saw','CPCB recorded grasses alongside plantations in 2024. DDA described native planting in several layers; the inspection did not independently identify every planted species.',3],
    ['fauna','Birds of seasonal water','DDA reported resident and migratory birds around a depression converted to open water. The report does not separate breeding records from birds passing through.',3],
    ['fauna','A dated visitor account','The inauguration coverage named the Indian paradise flycatcher among visiting birds. This is a press account rather than a systematic survey; it cannot establish frequency of use.','opening'],
    ['history','An eastern floodplain corridor','DDA’s 2022 committee papers describe a strip between the Old Railway Bridge and ITO Barrage. The plan combined a riverside green buffer with protection of depressions that hold water.',2],
    ['history','Opening and later fieldwork','The inauguration was reported in September 2022. Opening the project to visitors was a milestone in its development, not the end of ecological change.','opening'],
    ['history','Shaping the basin','In 2024 CPCB distinguished paved sections of path from earth tracks and documented work to turn natural depressions into water bodies.',3],
    ['challenges','Construction debris','Papers presented in January 2022 recorded waste dumps near Asita East and recommended clearance. The attribution of the dumping was reported, not established by this profile.',2]
  ],
  'yamuna-park':[
    ['flora','Salt-tolerant pioneers','The restoration account describes alkaline soil, saline groundwater and a sparse cover of halophytes, plants adapted to salt. Moisture tolerance and the order in which plants establish were important in rebuilding plant communities.','reclaim'],
    ['flora','Khirni and jamun','The fruit conservatory includes khirni and jamun. DDA describes trees above smaller trees, shrubs and herbs, with climbers using the taller vegetation for support. The different layers spread foliage through the vertical space.',2],
    ['fauna','Birds in the fruit conservatory','Yellow-footed green pigeons and coppersmith barbets are among birds recorded in the conservatory. The source associates them with this planted collection rather than every part of the park.',2],
    ['fauna','Wetland food webs','The park account describes aquatic plants, plankton and fish. The distinction between photosynthetic plankton and animal plankton helps explain how energy can pass from microscopic producers to larger consumers.',3],
    ['history','Starting with difficult soils','Phase I restoration began in 2002 on a flat, largely bare site. Rather than establish a single tree plantation, the team developed forest, marsh and grassland communities on land with very different moisture requirements.','reclaim'],
    ['history','Creating differences in elevation','Excavating two wetlands supplied soil to raise neighbouring ground. The design paired rainwater storage in the lower areas with less flood-prone ground for terrestrial vegetation.','marsh'],
    ['challenges','Salinity during establishment','The Phase I account describes saline groundwater and alkaline ground at the start of work in 2002. These are historical constraints, not recent soil measurements.','reclaim']
  ],
  lodhi:[
    ['flora','Arjun, neem and jamun','NDMC lists arjun, neem and jamun among garden trees. The canopy is a habitat layer distinct from the low, managed collections in the herbal and bonsai gardens.',2],
    ['flora','Arjun · Terminalia arjuna','The Delhi tree register supplies the botanical name for arjun. The evidence for the garden itself is the separate municipal inventory.','trees','Delhi reference'],
    ['fauna','White-breasted waterhen · Amaurornis phoenicurus','A Birda observation published through GBIF records this waterbird on 29 January 2026. This is evidence of a visit on one day, not a measure of density or year-round residence.',4],
    ['fauna','Residents and visitors','NDMC identifies the garden as habitat for both resident and migratory birds. A list collected in one season would not describe the full annual community.',2],
    ['history','A garden around older monuments','The municipal account dates the inauguration of Lady Willingdon Park to April 1936. The public garden is thus much younger than the monuments around which it was laid out.',2],
    ['history','Specialist collections','The garden acquired a glasshouse in 1970, a national bonsai collection in 1996 and a medicinal plant garden in 2007. These additions brought cultivated collections into a landscape also used by wild birds.',2],
    ['challenges','Evidence gap','The municipal garden inventory describes habitat and plant collections, not a dated incident or environmental damage assessment.',2,'Evidence gap'],
    ['fauna','House sparrow · Passer domesticus','Delhi designated the house sparrow as its state bird in October 2012. It feeds on seeds and insects and nests in cavities in buildings and trees. This city-wide association is not a sighting at Lodhi Gardens.','sparrow','City signature · Delhi only']
  ],
  yamuna:[
    ['flora','Water hyacinth · Eichhornia crassipes','Delhi’s frothing study recorded extensive floating growth near the Hindon cut. Mats can physically cover open water. The study considered decomposing vegetation as a possible contributor to foaming, not a complete explanation.','weed'],
    ['flora','Bank vegetation','The eastern floodplain plan proposed native trees and grasslands around natural depressions. These were design objectives for one bank, not a vegetation census of the entire Delhi reach.',2],
    ['fauna','Fish communities along the river','ICAR sampled fish at ITO and Wazirabad as part of a nine-site survey. Species richness varied between reaches. Combining all records would wrongly assign upstream and downstream fish to Delhi.','fish'],
    ['history','A river constrained by embankments','The flood department records repeated inundation in Delhi during the twentieth century. In 1978 a breach upstream of Wazirabad allowed water into settled areas despite an embankment built to contain it.','flood'],
    ['history','Making space for floodwater','By 2022 the east-bank plan included preserving low points where floodwater can collect. Managing a river corridor involves the adjacent land as well as the channel itself.',2],
    ['challenges','Low dissolved oxygen at ISBT Bridge','On 5 August 2025 DPCC measured 2 mg/L of dissolved oxygen at ISBT Bridge, below the Class C minimum of 5 mg/L. That sample is not a measurement at this pin or elsewhere along the river.',3],
    ['challenges','Floating vegetation','The Delhi study documented heavy accumulations of water hyacinth at particular reaches. The observed cover does not establish a single cause of river foam.','weed']
  ],
  asola:[
    ['flora','Dry thorn forest','The 2014 Ridge account describes a discontinuous layer of thorn trees interspersed with open ground. Open patches are part of this habitat, not automatically evidence of forest loss.',3],
    ['flora','Invasive mesquite · Prosopis juliflora','The sanctuary account recorded extensive Prosopis juliflora and described planting indigenous vegetation to limit its spread. This is historical evidence, not a current estimate of cover.',3],
    ['flora','Competition in the Northern Aravalli','The regional flora describes how dense mesquite stands can displace grasses and compete with native plants. That mechanism is documented regionally; its magnitude at this sanctuary is not quantified.','mesquite','Regional context'],
    ['fauna','Leopard · Panthera pardus','The Forest Department reports leopard detections in the sanctuary from camera trapping initiated by BNHS in 2020. Repeated camera detections are not a count of distinct animals.','ridge'],
    ['fauna','Striped hyena · Hyaena hyaena','The same camera survey documented striped hyena. The department discusses the wider Aravalli corridor as a route for mammal movement, connecting habitat beyond the sanctuary boundary.','ridge'],
    ['history','Protection on the Southern Ridge','In October 1986 Delhi notified land in Asola, Sahurpur and Maidan Garhi for wildlife protection. A further notification followed in April 1991. The sanctuary protects part of the northern end of the Aravalli range.',2],
    ['history','Managing the vegetation','By 2014 the Forest Department described a second task beyond legal designation: establishing indigenous plants where soil and moisture permitted to limit further spread of mesquite.',3],
    ['challenges','Invasion of thorn forest','The 2014 sanctuary account documented widespread Prosopis juliflora. It describes a management concern, not an instruction for visitors to remove vegetation.',3]
  ]
};

export function profileNotes(place){
  const sources=place.sources.map((s,i)=>({...s,id:String(i+1),kind:s.kind||(['Hindustan Times','Down To Earth'].includes(s.publisher)?'reporting':s.publisher.includes('GBIF')?'occurrence':'agency')}));
  const local={inventory:place.reference,swift:place.observations[0]?.source,tiger:place.observations[1]?.source};
  const passages=(place.notes??notes[place.id]).map(([topic,title,text,key,scope='Site'],i)=>{
    const sourceId=String(key);
    if(typeof key==='string'&&!sources.some(s=>s.id===sourceId)){
      const {passages:unused,...meta}=extra[key]||local[key];
      sources.push({...meta,id:sourceId,kind:meta.kind||(meta.publisher==='GBIF'?'occurrence':'agency')});
    }
    const kind=sources.find(s=>s.id===sourceId).kind;
    return {id:place.id+'-'+i,topic,title,text,scope,sourceId,kind};
  });
  return {sources,passages};
}
