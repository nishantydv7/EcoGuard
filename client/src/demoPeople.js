import {demoDetails} from './demoDetails.js';
// Read-only fixtures. No sessions, account identifiers or database writes.
const entries=[
  ['Khushi','Lodhi Gardens',28.59,77.22,'Visitor review','I enjoyed the shade and sketched the tree canopy from the path.'],
  ['Nidhi','Dwarka',28.59,77.04,'Issue','A broken bin left loose wrappers near the cycle lane.'],
  ['Priya','Rohini',28.72,77.11,'Contribution','Helped our housing society label dry and wet waste bins.'],
  ['Meera','Sanjay Lake',28.61,77.31,'Visitor review','Watching quietly from the path was the best part of our morning walk.'],
  ['Ajay','Kalkaji',28.54,77.26,'Issue','Spotted bags of rubble blocking the footpath.'],
  ['Vikram','Hauz Khas',28.55,77.19,'Contribution','Led a neighbourhood walk about keeping food scraps away from waterbirds.'],
  ['Aarav','Yamuna Biodiversity Park',28.73,77.21,'Visitor review','The guided visit helped me notice the different layers of vegetation.'],
  ['Dev','Patel Nagar',28.65,77.16,'Contribution','Collected used paper for our school recycling drive.'],
  ['Ananya','Jakkur Lake',13.09,77.61,'Visitor review','I brought binoculars and watched the water from a distance.'],
  ['Kavya','Indiranagar',12.98,77.64,'Issue','Noticed a pile of discarded packaging near the bus stop.'],
  ['Latha','Jayanagar',12.93,77.58,'Contribution','Organised a cloth bag exchange at the weekly market.'],
  ['Sneha','Cubbon Park',12.98,77.59,'Visitor review','The quiet avenues made it easy to listen for birds.'],
  ['Rohan','Whitefield',12.97,77.75,'Issue','An overflowing bin was spilling onto the pavement.'],
  ['Manoj','Hebbal',13.05,77.59,'Contribution','Helped volunteers explain how to report dumping without handling waste.'],
  ['Aditya','Lalbagh Botanical Garden',12.95,77.59,'Visitor review','The plant labels gave me ideas for a nature journal.'],
  ['Ravi','Yelahanka',13.1,77.57,'Issue','Reported discarded tyres beside a service road.'],
  ['Asha','Janakpuri',28.62,77.09,'Issue','Noticed plastic cups blown across the park entrance.'],
  ['Sunita','Civil Lines',28.68,77.23,'Contribution','Hosted a small composting workshop for neighbours.'],
  ['Tara','Sankey Tank',13.01,77.57,'Visitor review','I liked the changing reflections on the water at sunset.'],
  ['Geetha','JP Nagar',12.9,77.58,'Contribution','Helped our apartment group switch to reusable event cups.'],
  ['Kabir','Shahdara',28.68,77.29,'Issue','A stack of abandoned cartons narrowed the walkway.'],
  ['Harjit','Bhalswa Lake',28.74,77.17,'Visitor review','I enjoyed looking across the water without approaching resting birds.'],
  ['Arun','Bellandur',12.93,77.67,'Issue','Noticed discarded furniture near a public path.'],
  ['Prakash','Malleshwaram',13.01,77.54,'Contribution','Helped a residents’ group record shade trees along our street.'],
  ['Pragati','Saket',28.52,77.21,'Issue','A torn garden waste sack was spilling clippings into the storm drain.']
];
export const demoPeople=entries.map(([name,area,lat,lng,type,text],index)=>({
  name,area,position:[lat,lng],type,text,index,demo:true,
  city:lat>20?'Delhi':'Bengaluru'
}));

// Each example has one author and one place. The same record drives the directory,
// map, read-only profile and place card; none is submitted to the live API.
const places={
  Khushi:'lodhi',Meera:'sanjay',Vikram:'hauz-khas',Aarav:'yamuna-park',Harjit:'bhalswa',
  Ananya:'jakkur',Sneha:'cubbon',Aditya:'lalbagh',Tara:'sankey',Manoj:'hebbal'
};
const pictures={Khushi:0,Latha:1,Sunita:2,Prakash:3};
const extra=[
  ['Aarav','yamuna-park','Yamuna Biodiversity Park','Contribution','Joined a guided bird count and recorded the time spent observing from the trail.'],
  ['Aditya','lalbagh','Lalbagh Botanical Garden','Contribution','Made a shared field journal of tree labels with my classmates, using sketches instead of collecting leaves.'],
  ['Harjit',null,'Bhalswa Lake','Issue','A public bin near the walking route was full, with cups blowing towards the water.'],
  ['Tara',null,'Sankey Tank','Issue','Food wrappers were scattered beside a bench on the walking path.'],
  ['Priya','bhalswa','Bhalswa Lake','Contribution','Helped prepare a sorting guide for a supervised lakeside cleanup.'],
  ['Sunita','lodhi','Lodhi Gardens','Contribution','Prepared a composting demonstration for a neighbourhood garden group.'],
  ['Dev','sanjay','Sanjay Lake','Contribution','Organised a bring-your-own-bottle walk along the lake path.'],
  ['Ajay','asita','Asita East','Visitor review','The contrast between the grassland and river made me slow down and listen.'],
  ['Nidhi','neela-hauz','Neela Hauz','Visitor review','The wetland visit helped me understand how planted beds can filter water.'],
  ['Kabir','yamuna','Yamuna River','Contribution','Made a bilingual leaflet about keeping waste out of storm drains.'],
  ['Asha','shamsi','Shamsi Talab','Contribution','Helped our group plan a litter-free heritage walk.'],
  ['Vikram','asola','Asola–Bhatti','Visitor review','On a permitted walk I appreciated the guide’s advice to keep our distance from wildlife.'],
  ['Latha','cubbon','Cubbon Park','Contribution','Brought reusable bags for a volunteer group’s plastic-free picnic.'],
  ['Geetha','puttenahalli','Puttenahalli Lake · JP Nagar','Contribution','Helped design a reminder not to throw food into the lake.'],
  ['Prakash','lalbagh','Lalbagh Botanical Garden','Contribution','Sketched canopy shapes for a volunteer tree identification guide.'],
  ['Rohan','bellandur','Bellandur Lake','Contribution','Shared a guide to reporting litter without approaching the water.'],
  ['Ravi','madiwala','Madiwala Lake','Visitor review','I liked watching waterbirds from a distance instead of trying to feed them.'],
  ['Kavya','ulsoor','Ulsoor Lake','Visitor review','I enjoyed sketching the islands from the public lakeside walkway.'],
  ['Arun','turahalli','Turahalli Forest','Contribution','Shared a reminder to check access rules and stay outside the restricted reserve.'],
  ['Pragati','neela-hauz','Neela Hauz','Contribution','Made a field sketch of the wetland beds for a school water conservation display.'],
  ['Ananya','jakkur','Jakkur Lake','Contribution','Helped a volunteer group count waterbirds from the public path without approaching nests.'],
  ['Khushi',null,'Lodhi Gardens','Issue','Plastic plates had collected around a lawn sprinkler near the path.'],
  ['Priya',null,'Rohini','Issue','Noticed an open pile of mixed market waste beside the recycling bins.'],
  ['Dev',null,'Patel Nagar','Issue','Discarded paint tins were left beside a street tree. I reported them without touching them.'],
  ['Meera',null,'Sanjay Lake','Issue','Loose fishing line was caught in reeds beside the walkway. I alerted park staff.'],
  ['Sunita',null,'Civil Lines','Issue','A pile of swept leaves was smouldering by the roadside.'],
  ['Ananya',null,'Jakkur Lake','Issue','Several disposable bottles were trapped at the inlet screen.'],
  ['Latha',null,'Jayanagar','Issue','Vegetable waste was blocking a drain outside the market.'],
  ['Sneha',null,'Cubbon Park','Issue','Noticed loose plastic ties left on tree trunks after an event.'],
  ['Manoj',null,'Hebbal','Issue','Broken glass was scattered along the pedestrian approach to the lake.'],
  ['Geetha',null,'JP Nagar','Issue','A discarded mattress was blocking access to the waste collection point.'],
  ['Prakash',null,'Malleshwaram','Issue','Noticed bags of construction sand covering a tree pit.'],
];
export const examples=demoPeople.flatMap(person=>{
  const {name,area,type,text,index}=person;
  const entries=[[name,places[name],area,type,text],...extra.filter(row=>row[0]===name)];
  return entries.map(([,resourceId,area,type,text],i)=>({
    author:person,resourceId,area,type,text,demo:true,...demoDetails(name,area,type),
    date:new Date(Date.UTC(2025,1+index%8,3+index%21+i*24)).toISOString().slice(0,10),
    image:i===entries.findLastIndex(row=>row[3]!=='Issue')?pictures[name]:undefined
  }));
});
