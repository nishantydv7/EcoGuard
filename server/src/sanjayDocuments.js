// Manually checked factual notes, not reproductions. Each named passage is a
// semantic chunk; its key stays stable if the document is reordered.
export const documents=[
  {
    id:'sl-duac',publisher:'Delhi Urban Art Commission',date:'2018-01',
    title:'The Enabling of Safe Public Spaces in Delhi',
    url:'https://duac.org.in/Upload/City%20Level%20Studies/Vision%20of%20Delhi/653209398198444.pdf#page=51',
    section:'Sanjay Jheel, Trilokpuri case study · printed pp. 98–99',
    passages:{
      origins:['discover','Before the park, rainfall pooled in low ground near Trilokpuri and Mayur Vihar Phase II. DDA developed Sanjay Lake in the 1970s; the case study dates its opening to 1982.'],
      landscape:['discover','The study placed roughly 17 hectares of lake within a larger wooded park of about 69 hectares in East Delhi.'],
      paths:['protect','The team observed residents walking and jogging around the lake. Its field notes recorded few waste bins at the time of the study.']
    }
  },
  {
    id:'sl-ncr',publisher:'National Capital Region Planning Board',date:null,
    title:'Functional Plan for Ground Water Recharge in NCR',
    url:'https://ncrpb.nic.in/pdf_files/NCR%20Final%20Report.pdf#page=145',
    section:'§10.3.4 · Shelf Project of Sanjay Lake, NCT-Delhi',
    passages:{
      maps:['discover','Survey maps from 1911 onward showed a depression on the old East Delhi floodplain. Rainwater from the local catchment collected there without a natural outlet.'],
      water:['discover','The plan described evaporation as the main way water left the lake, with a smaller share filtering into the aquifer.'],
      oxygen:['challenges','The plan linked past untreated sewage entering through drains to very low dissolved oxygen and foul odour.'],
      diversion:['challenges','At the time of the report, eight of eleven drains had been diverted. The authors still described some remaining inflows.'],
      habitat:['protect','The plan identified bird habitat, recreation and groundwater recharge as objectives for the lake, not verified restoration outcomes.'],
      runoff:['protect','Rainwater from the neighbourhood drained toward the lake. The plan proposed reducing incoming organic nutrients.']
    }
  },
  {
    id:'sl-study',publisher:'AccScience Publishing · Asian Journal of Water, Environment and Pollution',date:'2020-10-31',
    title:'Water Quality Assessment of a Water Body using Principal Component Analysis – Sanjay Lake, New Delhi, India',
    section:'Public abstract · DOI 10.3233/AJW200047',
    url:'https://doi.org/10.3233/AJW200047',
    passages:{
      sampling:['challenges','In January 2020 researchers sampled 10 sites at Sanjay Lake and analysed 16 variables, including dissolved oxygen, phosphate and nitrate.'],
      uncertainty:['challenges','The January 2020 study suggested that sewage and untreated industrial discharges might have affected water quality. Its statistical analysis did not establish a definite cause.']
    }
  },
  {
    id:'sl-dda',publisher:'Delhi Development Authority',date:null,
    title:'Horticulture Division – 7',section:'Green Area Sanjay Lake Ph-I & II · Mayur Vihar',
    url:'https://dda.gov.in/horticulture/horticulture-Division-7',
    passages:{forest:['discover','DDA listed the green area around Sanjay Lake phases I and II in Mayur Vihar as protected forest. This designation describes the green area, not the water surface.']}
  },
  {
    id:'sl-dpgs',publisher:'Delhi Parks and Gardens Society',date:null,
    title:'List of Water Bodies',section:'Entry 48 · Sanjay Lake, Mayur Vihar',
    url:'https://dpgs.delhi.gov.in/sites/default/files/DPGS/generic_multiple_files/wb_list_1040.pdf#page=9',
    passages:{area:['discover','The Delhi inventory listed Sanjay Lake in Mayur Vihar, East Delhi, with an area of 170000 square metres. This inventory entry is not a measurement of present water spread.']}
  }
].map(doc=>({...doc,checked:'2026-12-27',place:'sanjay'}));
