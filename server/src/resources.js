import {bengaluru} from './bengaluru.js';
import {profileNotes} from './profileNotes.js';
import {additions,contextFor} from './explorer.js';
import { Router } from 'express';

const checked='2026-12-26';
const directory='https://dpgs.delhi.gov.in/sites/default/files/';
function source(title,publisher,url,date=null){
  return {title,publisher,url,date,checked};
}
const inventory=page=>source('Water bodies prioritised for rejuvenation · p. '+page,'State Wetland Authority, Delhi',directory+'SWA/generic_multiple_files/visible_wbs-listed-631-wb.pdf#page='+page);
const tourism=page=>source('Hauz Khas '+page,'Delhi Tourism','https://www.delhitourism.gov.in/dt/explore_the_city/hauz_khas_'+page+'.html');

function place(id,name,category,position,summary,action,sources,records){
  // Source indexes are one-based within each profile. The first documents the point.
  const evidence=records.map(([topic,text,...references])=>({topic,text,references}));
  return {id,name,category,position,locationSource:1,summary,action,sources,evidence,current:null};
}
const original=[
  place('hauz-khas','Hauz Khas Lake','Lake',[28.55467,77.19180],
    'A royal water supply became a place to experiment with floating wetlands in South Delhi.',
    'Leave floating planting beds undisturbed and take food packaging home.',
    [inventory(29),tourism('reservoir'),tourism('fort'),
      source('Bioremediation of Lakes, Delhi','GFDRR','https://www.gfdrr.org/sites/default/files/publication/A%20Catalogue%20of%20Best%20Practices%20for%20Building%20Flood%20Resilience.pdf#page=29','2022')],
    [['story','The reservoir supplied the medieval city of Siri. The two tourism accounts differ in how precisely they date the complex; no exact construction year is assumed here.',2,3],
     ['value','Restoration teams used floating wetlands as part of a biological approach to cleaning the lake.',4],
     ['challenge','The case study links wastewater entering the lake to algae and unpleasant odours.',4]]),
  place('bhalswa','Bhalswa Lake','Wetland',[28.74157,77.17197],
    'A curved wetland near Jahangirpuri has provided a stopping place for migrating birds.',
    'Watch birds from a distance. Avoid disturbing flocks or leaving fishing line along the shore.',
    [inventory(7),source('Second interim committee report · Bhalswa Lake','National Green Tribunal archive','https://www.greentribunal.gov.in/sites/default/files/all_documents/SecondInterimReportCommitteeOriginalApplicationNo-496-%20201631.07.2019._compressed.pdf#page=53','2019-07-31'),
      source('Delhi Jal Board initiates clean-up and rejuvenation of Bhalswa Lake','Hindustan Times','https://www.hindustantimes.com/cities/delhi-news/delhi-jal-board-initiates-clean-up-and-rejuvenation-of-bhalswa-lake-101647949442903.html','2022-03-22')],
    [['story','A committee described the original horseshoe shape. A later account reported the start of a lake clean-up.',2,3],
     ['value','The committee recorded a habitat for waterbirds, including seasonal visitors.',2],
     ['challenge','The report documented waste along the shoreline. A clean-up announcement is not proof of recovery.',2,3]]),
  place('sanjay','Sanjay Lake','Lake',[28.61451,77.30199],
    'In Mayur Vihar, an old low point in the floodplain collected rain from the surrounding land.',
    'Keep litter out of rain drains and stay on paths away from nesting birds.',
    [inventory(1),source('Groundwater recharge in the National Capital Region · Sanjay Lake','Roads for Water archive','https://roadsforwater.org/wp-content/uploads/2013/10/Sharma_2009_Groundwater_Recharge_Few_Examples_No_Rural_Only_Urban.pdf#page=104','2009')],
    [['story','The lake occupies a depression that received local runoff without a natural outlet.',2],
     ['value','Alongside rainwater storage, the study describes a habitat for birds.',2],
     ['challenge','Sewage inflows reduced oxygen in the water. The study also reported diversion of several drains.',2]]),
  place('neela-hauz','Neela Hauz Biodiversity Park','Biodiversity Park',[28.52088,77.16147],
    'At this South Delhi park, the lake is the landmark. The pin marks the water body, not a visitor entrance.',
    'Use marked paths and leave wetland plants in place. Do not enter treatment areas.',
    [source('Water bodies · Mehrauli (Kishangarh), Neela Hauz','Delhi Jal Board','https://delhijalboard.delhi.gov.in/sites/default/files/Jalboard/universal-tab/rwh.pdf#page=188'),
      source('Neela Hauz Biodiversity Park','Delhi Biodiversity Foundation, DDA','https://delhibiodiversityparks.org/neela-hauz.html'),
      source('Biodiversity parks · Neela Hauz','Delhi Development Authority','https://library.ignfa.gov.in/wp-content/uploads/2026/01/Resource-material_Biodiversity-Park_Delhi-Development-Authority.pdf#page=182')],
    [['story','Rain drained from the surrounding Ridge into a natural hollow. DDA describes a former drinking-water source and a park opening in 2016.',2,3],
     ['value','The restoration design routes incoming water through a constructed wetland for treatment.',2],
     ['challenge','DDA describes dumping during bridge construction and sewage entering the lake before restoration.',2]]),
  place('shamsi','Shamsi Talab','Pond',[28.51364,77.17757],
    'Beside Jahaz Mahal in Mehrauli, this historic tank connects a neighbourhood to its water heritage.',
    'Keep offerings and packaging out of the tank. View the monument from permitted areas.',
    [source('List of water bodies · Hauz-e-Samshi (A)','Delhi Parks and Gardens Society',directory+'DPGS/generic_multiple_files/wb_list_1045_1.pdf#page=48'),
      source('Jal Itihas Utsav at Shamsi Talab','Ministry of Jal Shakti, PIB','https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=1981186&lang=2&reg=48','2023'),
      source('13th-century water body in Delhi dying for lack of attention, sustained revival plan','Down To Earth','https://www.downtoearth.org.in/water/13th-century-water-body-in-delhi-dying-for-lack-of-attention-sustained-action-58133','2017-06-20')],
    [['story','A 2017 account dates the tank to the 13th century. In 2023 the ministry chose it for a water heritage festival.',3,2],
     ['value','The tank depends on its catchment — the surrounding land that directs rain towards it.',3],
     ['challenge','Reporting in 2017 described shrinking catchment, waste dumping and sewage discharge.',3]])
];

const delhi=[...original,...additions.map(fields=>place(...fields))].map(p=>({...p,...contextFor(p.id),city:'Delhi'}));
export const catalogue=[...delhi,...bengaluru];
export const resourceNames=new Map(catalogue.map(p=>[p.id,p.name]));

export function resourceRouter(){
  const router=Router();
  router.get('/',(req,res)=>{
    const city=req.query.city??'Delhi';
    if(!['Delhi','Bengaluru'].includes(city))return res.status(400).json({error:'Unsupported city'});
    res.json(catalogue.filter(p=>p.city===city).map(({id,name,category,position,area,city})=>({id,name,category,position,area,city})));
  });
  router.get('/:id',(req,res)=>{
    const place=catalogue.find(item=>item.id===req.params.id);
    if(!place||req.query.city!==undefined&&req.query.city!==place.city)return res.status(404).json({error:'Place not found'});
    const {notes,...profile}=place;
    res.json({...profile,knowledge:profileNotes(place)});
  });
  return router;
}
