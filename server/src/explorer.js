// Editorial snapshots. OSM points are general references, never animal sightings.
const ref=(title,publisher,url,date=null)=>({title,publisher,url,date,checked:'2026-12-27'});
const osm=path=>ref('Map reference · ODbL 1.0','© OpenStreetMap contributors','https://www.openstreetmap.org/'+path);
const dda='Delhi Development Authority';
const wetland=ref('Asita East · field inspection, §2.2.6 and photographs pp. 20–22','Central Pollution Control Board','https://www.greentribunal.gov.in/sites/default/files/news_updates/Status%20Report%20by%20CPCB%20in%20OA%20No.%20574%20of%202024%20%28News%20item%20titled%20DDA%20ignores%20directions%20to%20remove%20official%20construction%20on%20floodplain%2C%20builds%20more.pdf#page=20','2024');
const plan=ref('Asita East · technical committee, site III',dda,'https://dda.gov.in/sites/default/files/technical_committee/1st_TC_05_01_2022.pdf#page=69','2022-01-05');
const park=ref('Yamuna Biodiversity Park · visitor zone','Delhi Biodiversity Foundation, DDA','https://delhibiodiversityparks.org/yamuna-biodiversity-park.html');
const urban='Urban Nature Spot',eco='Ecological Site',local='Local Nature Spot',tour='Tourist Destination';

export const additions=[
  ['asita','Asita East','Wetland',[28.62968,77.26225],
    'Grassy banks and shallow water on the eastern Yamuna floodplain, between the Old Railway Bridge and ITO Barrage.',
    'Keep to authorised paths. Watch waterbirds from a distance without entering the grass.',
    [{...wetland,url:wetland.url.replace('page=20','page=22')},plan,wetland],
    [['story','DDA planned a green buffer along the river. In 2024 inspectors recorded grasses and a depression being shaped into a water body.',2,3],
     ['value','DDA described native planting in several layers and reported both resident and migratory birds.',3],
     ['challenge','The 2022 committee papers recorded waste dumps and recommended protecting floodplain wetlands. This is not an assessment of the site today.',2]]],
  ['yamuna-park','Yamuna Biodiversity Park','Biodiversity Park',[28.739745,77.212802],
    'A mosaic of grassland, forest and wetland on the west bank near Wazirabad.',
    'Stay in the visitor zone and use the interpretation trails. Leave fruit for wildlife.',
    [osm('way/528700911'),park,ref('Yamuna park · ecological development','Delhi Biodiversity Foundation, DDA','https://delhibiodiversityparks.org/yamuna-biodiversity-park-03.html')],
    [['story','The park developed on degraded land. The foundation distinguishes the visitor area from the nature reserve.',2,3],
     ['value','Different forest layers provide distinct habitats. Wetlands support aquatic vegetation, plankton and fish.',2,3],
     ['challenge','The foundation describes historical land degradation but gives no dated assessment of present pressures.',3]]],
  ['lodhi','Lodhi Gardens','Park',[28.59348,77.21956],
    'An urban garden where mature trees shelter resident and visiting birds.',
    'Watch from the garden paths. Leave branches and leaf litter where they are and do not feed birds.',
    [osm('way/80442502'),ref('Important Gardens of NDMC · pp. 1–2','New Delhi Municipal Council','https://ndmc.gov.in/departments/Departments/Horticulture/Important%20Gardens%20of%20NDMC.pdf'),
     ref('Lodhi Garden · visitor information','Delhi Tourism','https://delhitourism.gov.in/tourist_place/lodi_tomb.html'),
     ref('White-breasted waterhen · occurrence 6568735368 · CC BY 4.0','Birda – Global Observation Dataset via GBIF · doi:10.15468/6kud7x','https://www.gbif.org/occurrence/6568735368','2026-01-29')],
    [['story','The municipal account dates the garden to 1936. It was formerly called Lady Willingdon Park.',2,3],
     ['value','NDMC describes bird habitat among trees including arjun, neem and jamun.',2],
     ['challenge','The garden inventory is not a dated assessment of environmental problems. No such assessment is available in this pilot.',2]]],
  ['yamuna','Yamuna River','River',[28.625496,77.253853],
    'Delhi’s river corridor connects open water with a floodplain of grass and seasonal pools.',
    'View the river from permitted public areas away from unstable banks. Keep waste out of drains and do not enter the water.',
    [osm('node/6101954292'),plan,ref('River Yamuna · August 2025 sampling, annexure 06','Delhi Pollution Control Committee','https://www.dpcc.delhigovt.nic.in/uploads/common/8985c1d01d43992891ffc54018cf7d18.pdf#page=35','2025-08-05')],
    [['story','In 2022 DDA described plans to retain natural depressions along the east bank.',2],
     ['value','The floodplain plan links riverside grasslands and native woodland with wetland protection.',2],
     ['challenge','On 5 August 2025, DPCC recorded dissolved oxygen of 2 mg/L at ISBT Bridge, below the Class C minimum of 5. This sample is not from the map pin or representative of the whole river.',3]]],
  ['asola','Asola–Bhatti Wildlife Sanctuary','Wildlife Area',[28.45472,77.2296],
    'A protected stretch of the Southern Ridge at the northern end of the Aravalli hills.',
    'Confirm permits with the Forest Department before travelling. Follow authorised trails and keep sightings and nesting locations private.',
    [osm('relation/1943211'),ref('Sanctuaries · notification history','Delhi Forest Department','https://forest.delhi.gov.in/forest/sanctuaries'),
     ref('An introduction to the Delhi Ridge · sanctuary vegetation','Delhi Forest Department','https://forest.delhi.gov.in/sites/default/files/generic_multiple_files/an_introduction_to_the_delhi_ridge.pdf#page=105','2014'),
     ref('Delhi Wildlife Protection Rules · tourist entry','Delhi Forest Department','https://forest.delhi.gov.in/sites/default/files/generic_multiple_files/ar_thedelhiwildlife_protection_rules_1973.pdf#page=9','1973')],
    [['story','The Forest Department records sanctuary notifications in 1986 and 1991.',2],
     ['value','Open patches interrupt the dry thorn forest, part of a protected landscape for Ridge wildlife.',2,3],
     ['challenge','The 2014 Ridge account described widespread Prosopis juliflora and efforts to resist its further spread. Current extent is unknown.',3]]]
];

const profiles={
  sanjay:['Mayur Vihar',[local,urban],'Lake and wooded banks','Painted stork, common pochard and river lapwing appear in the wetland inventory.',
    ref('Sanjay Lake · wetland inventory','MoEFCC Wetland Division','https://www.greentribunal.gov.in/sites/default/files/news_updates/REPORT%20BY%20MOEF%28WETLAND%20DIVISION%29%20IN%20OA%20NO.%20351%20of%202019%20%28RAJA%20MUZAFFAR%20BHAT%20VS.%20STATE%20OF%20J%20%26%20K%20%26%20ORS%29.pdf#page=114')],
  'hauz-khas':['Hauz Khas',[tour,urban],'Reservoir and floating wetlands','Floating planting beds are documented; plant species were not verified.',4],
  bhalswa:['Jahangirpuri',[eco],'Horseshoe wetland','Seasonal waterbirds were recorded. Individual species are not confirmed here.',2],
  'neela-hauz':['Kishangarh',[eco,urban],'Constructed wetland and forest drainage','The foundation describes native planting and root zones that help filter wastewater.',2],
  shamsi:['Mehrauli',[local],'Rain-fed tank and catchment','No reviewed species inventory yet.',3],
  asita:['East Delhi',[eco,urban],'Floodplain grass and shallow wetland','Native planting and migratory birds were reported by DDA. No species count is independently verified.',3],
  'yamuna-park':['Wazirabad',[eco,urban],'Forest, wetland and grassland','The conservatory includes khirni and jamun. Watch for yellow-footed green pigeons and coppersmith barbets.',2,'Restricted Access','Visitor zone only. Confirm entry arrangements before travel.'],
  lodhi:['Lodhi Road',[urban,tour],'Tree canopy and landscaped garden','Arjun, neem and jamun are listed by NDMC. Birda recorded a white-breasted waterhen (Amaurornis phoenicurus) on 29 January 2026 via GBIF. One record is not a population estimate.',4,'Public Access','Delhi Tourism lists public entry. Check local notices for closures.'],
  yamuna:['Delhi reach',[eco],'River channel and floodplain','The east bank plan proposed native floodplain trees and grasses. This is not a survey of river species.',2],
  asola:['Southern Ridge',[eco],'Tropical dry thorn forest','The Ridge account describes thorn trees and open ground. Species observations are not mapped.',3,'Permit Required','Tourist entry requires a permit under the published Delhi rules. Check the current process with the Forest Department.']
};
export function contextFor(id){
  const [area,badges,habitat,wildlife,reference,access='Access unknown',visit='Entry conditions not verified. Check with the managing authority before visiting.']=profiles[id];
  const observations=id==='neela-hauz'?[
    ['Pelopidas mathias','4949824789'],['Danaus chrysippus','4949824702']
  ].map(([name,key])=>({name,source:ref('Big Butterfly Month Counts 2020 · CC BY 4.0 · doi:10.15468/a85dz5',
    'GBIF','https://www.gbif.org/occurrence/'+key,'2020-09-13')})):[];
  const accessSource={asola:4,lodhi:3,'yamuna-park':2}[id];
  return {area,badges,habitat,wildlife,reference,access,visit,accessSource,observations,
    invasive:id==='asola'?'Prosopis juliflora · documented in the 2014 Ridge account.':null};
}
