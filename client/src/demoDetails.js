// Supplement the existing fictional records, never the authenticated submission store.
// Each outcome belongs to this particular scenario, not a city or agency statistic.
const contributions={
  'Aarav/Yamuna Biodiversity Park':['A morning bird count','We compared notes with the guide to avoid counting the same flock twice. The notes stayed with the group.','Checklist shared','birds'],
  'Aditya/Lalbagh Botanical Garden':['Sketching the canopy','We paired each drawing with the name on its garden label and marked uncertain matches for a return walk.','Journal shared','tree'],
  'Priya/Rohini':['Sorting starts at the bin','Neighbours tried picture labels with examples of food scraps and dry packaging. We moved both bins together so residents could sort in one stop.','Labels installed','bins'],
  'Priya/Bhalswa Lake':['A safer lakeside cleanup','Our guide separates ordinary litter from sharp or unknown material. The group marked a meeting point and left hazardous items for trained staff.','Guide shared','lake'],
  'Vikram/Hauz Khas':['Watch waterbirds without feeding them','We mapped two viewing stops on the public path and discussed why leftovers attract scavengers. Families took home a no-feeding checklist.','Walk completed','birds'],
  'Dev/Patel Nagar':['A second life for school paper','Students separated clean notebooks from coated wrappers and saved unused pages for rough work. The dry paper went to a local recycler.','Paper collected','paper'],
  'Dev/Sanjay Lake':['Refill on the walking trail','We asked walkers to carry filled bottles and marked refill stops on the route sheet. Volunteers packed out their own waste.','Walk completed','lake'],
  'Ananya/Jakkur Lake':['Counting birds from the bank','We split the path into sections and compared notes to avoid counting the same flock twice. The notebook stayed with the group, not a scientific database.','Walk logged','birds'],
  'Latha/Jayanagar':['Borrow a bag at the market','We washed donated cloth bags and set out a return basket beside the produce stalls. Vendors agreed to host another exchange next week.','Exchange open','bags'],
  'Latha/Cubbon Park':['Picnic without throwaway plates','Each family brought a lunch box and cutlery. We checked the lawn together and carried home leftovers and containers.','Picnic completed','park'],
  'Rohan/Bellandur Lake':['Report from a safe distance','A short guide shows how to describe litter from a public road, omit personal details and avoid entering the lake edge. It went to the neighbourhood group.','Guide shared','lake'],
  'Manoj/Hebbal':['A field guide to safe reporting','Volunteers practised using a nearby landmark instead of a home address. We added a reminder to keep children away from sharp waste.','Workshop held','paper'],
  'Asha/Shamsi Talab':['Leave no trace on a heritage walk','The route sheet now includes a refill reminder and a final litter check. The group agreed not to collect plants or disturb the banks.','Route prepared','lake'],
  'Sunita/Civil Lines':['From kitchen scraps to compost','We set up a ventilated container with dry leaves and vegetable peels. Residents shared a weekly rota to check moisture and odour.','Composter started','compost'],
  'Sunita/Lodhi Gardens':['What belongs in compost?','Using sample cards rather than collecting material in the garden, families sorted fruit skins, packaging and dry leaves. The host kept the kit for the next session.','Kit delivered','compost'],
  'Geetha/JP Nagar':['A reusable cup library','Residents replaced a stack of disposables with washable steel cups. A sign-out sheet now tracks cleaning and returns after events.','Cup library open','cups'],
  'Geetha/Puttenahalli Lake · JP Nagar':['Let birds find their own food','Our illustrated handout pairs quiet viewing tips with a reminder to take leftovers home. It was shared with walkers rather than posted on trees.','Handout shared','birds'],
  'Kabir/Yamuna River':['Where does a street drain lead?','The leaflet traces a wrapper from the kerb to a drain and on to a waterway. Neighbours reviewed the Hindi and English wording before distribution.','Leaflet reviewed','paper'],
  'Arun/Turahalli Forest':['Respect the forest boundary','Our group replaced an informal trail suggestion with a reminder to check official access notices. We planned the discussion outside the reserve.','Route revised','park'],
  'Prakash/Lalbagh Botanical Garden':['Recognise a tree by its crown','We compared silhouettes from the path with garden labels, leaving branches untouched. Uncertain sketches were marked for review.','Sketchbook shared','tree'],
};
const reports={
  Harjit:['Overflow near the lake path','I noted the nearest gate for the collection team and requested an extra pickup after the weekend.','Pickup requested','overflow'],
  Tara:['Snack packets by the benches','I sent the park team a description of the bench and asked them to check the nearby bin during their rounds.','Park staff notified','park'],
  Khushi:['Picnic plates beside a sprinkler','A grounds team would need to check the sprinkler before its next cycle and collect the plates without damaging the lawn.','Cleanup requested','park'],
  Nidhi:['Broken bin on the cycle lane','Loose wrappers were catching in bicycle wheels. The request identifies the damaged lid and asks for a replacement, not just another collection.','Repair requested','bins'],
  Priya:['Mixed waste at the market exit','Food scraps and plastic film were piled beside empty recycling containers. A separate organics pickup and clearer signs were suggested.','Awaiting pickup','bags'],
  Meera:['Fishing line caught in reeds','The line stretched across a resting area for birds. I noted the nearest path entrance and left removal to trained staff.','Specialist help requested','birds'],
  Ajay:['Rubble narrowing the footpath','People with pushchairs were diverting towards traffic. The report asks for a safe temporary barrier and a construction-waste collection.','Access concern','street'],
  Dev:['Paint tins beside a street tree','Some lids were loose. I requested a trained collection rather than putting unknown residue into a household bin.','Specialist help requested','tree'],
  Ananya:['Bottles trapped at the inlet','A band of floating plastic had gathered on the screen after rain. I requested an inspection from the bank without entering the channel.','Inspection requested','lake'],
  Kavya:['Packaging around a bus shelter','Flattened cartons and film obstructed the queue. I suggested a pickup outside peak hours and a check of nearby shop disposal points.','Pickup requested','paper'],
  Latha:['Market scraps blocking a drain','Water was pooling along the kerb after the stalls closed. I requested drain clearance and a covered container for spoiled vegetables.','Drain check requested','compost'],
  Sneha:['Plastic ties around tree trunks','Several ties were tight against the bark. A gardener should inspect them and remove them without cutting into the tree.','Gardener requested','tree'],
  Rohan:['Overflow at a busy crossing','Waste was falling into the crossing approach. In this example the bin was emptied and the collection schedule was flagged for review.','Bin emptied','overflow'],
  Manoj:['Glass on the lakeside approach','Fragments were scattered near a bend used by walkers and dogs. I marked the approach on the report and requested a supervised sweep.','Cleanup requested','lake'],
  Ravi:['Discarded tyres along a service road','Rainwater had collected inside two tyres. I asked for a dedicated tyre collection rather than trying to move them into traffic.','Pickup requested','street'],
  Sunita:['Smoke from a roadside leaf pile','I moved away from the smoke and alerted the local response team. The report asks for separate collection of leaf waste after the site is safe.','Response requested','tree'],
  Geetha:['Mattress blocking the collection bay','The item left little room for the collection cart. A bulky-waste pickup was requested with directions from the public entrance.','Bulky pickup requested','street'],
  Kabir:['Cartons across the walking route','A dry stack had tipped into the walkway. In this example the cartons were flattened and taken to a recycling collection point.','Walkway cleared','cartons'],
  Arun:['Furniture left on a public path','A broken chair and loose boards were narrowing the path. I requested bulky collection and cautioned neighbours about protruding nails.','Pickup requested','street'],
  Prakash:['Sand bags covering a tree pit','The bags covered the soil around the trunk. I requested that the contractor move the material without damaging surface roots.','Site check requested','tree'],
  Pragati:['Garden clippings spilling into a drain','The split sack was resting across the grate. I asked for a green-waste pickup and a check of the drain before the next rain.','Pickup requested','compost']
};

export function demoDetails(name,area,type){
  if(type==='Visitor review')return {};
  if(type==='Contribution'&&name==='Pragati')return {
    title:'Nanaji’s Tree',video:'nanaji',scene:'tree',status:'Memory shared',
    text:'ये पेड़ मेरे नानाजी ने लगाया था। इसकी हर शाखा से मेरी खूबसूरत यादें जुड़ी हैं। 🌳💚',
    detail:'A family memory about caring for a tree across generations.'
  };
  if(type==='Contribution'&&name==='Prakash'&&area==='Malleshwaram')return {
    title:'Tree Care Selfie',video:'tree-care',scene:'tree',status:'Tree care shared',
    text:'Checking in on a neighbourhood tree with our residents’ group.',
    detail:'We check the soil before watering and keep the base of the trunk clear.'
  };
  if(type==='Issue'&&name==='Asha')return {
    title:'Litter Issue Report',video:'litter-report',scene:'litter',status:'Cleanup requested',
    text:'Loose litter at the park entrance could blow into nearby planting beds.',
    detail:'I asked the grounds team to collect it and check the nearest bin.'
  };
  const [title,detail,status,scene]=type==='Issue'?reports[name]:contributions[name+'/'+area];
  return {title,detail,status,scene};
}
