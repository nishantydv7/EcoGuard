// File revision timestamps from Commons imageinfo. Dates are UTC.
const uploads={
  '1':'2016-09-29','0-t':'2016-09-29','2':'2017-05-23','3':'2017-05-23',
  '5-t':'2024-09-17','19-t':'2024-09-17','20-t':'2015-06-25',
  '9-t':'2017-06-30','13':'2016-12-18','10':'2016-03-06',
  '18-t':'2017-06-23','21-t':'2017-06-23','22-t':'2017-06-23',
  '148612248':'2024-05-22','148612255':'2024-05-22','154716129':'2024-10-31',
  '6935350':'2009-06-03','163460304':'2025-04-12'
};
function photo(file,title,caption,author,date,license='by-sa/4.0'){
  return {file,title:title.endsWith('.JPG')?title:title+'.jpg',caption,author,date,license,uploaded:uploads[file]};
}

export default {
  lalbagh:[
    {"file":"blr-24249062","title":"Lake_inside_Lalbagh_Botanical_Garden_Bangalore_An_Evening_View.jpg","author":"PrasanthR","date":"2010-01-03","uploaded":"2013-01-27","license":"by-sa/3.0","caption":"Evening at Lalbagh Lake"},
    {"file":"blr-194672048","title":"Bamboo_trees_at_the_Lalbaugh_Botanical_Garden.jpg","author":"Emerald.168","date":"2025-10-02","uploaded":"2026-06-27","license":"by-sa/4.0","caption":"Bamboo in the botanical garden"}
  ],
  cubbon:[
    {"file":"blr-28861901","title":"Cubbon_Park_View_W.jpg","author":"Augustus Binu","date":"2013-10-04","uploaded":"2019-08-31","license":"by-sa/3.0","caption":"Cubbon Park canopy"},
    {"file":"blr-4927019","title":"Cubbon_Park_Avenues.JPG","author":"Nvvchar","date":"2008","uploaded":"2019-08-30","license":"by-sa/3.0","caption":"Tree-lined avenues"}
  ],
  sankey:[
    {"file":"blr-5283792","title":"Sankey_Tank.jpg","author":"Ramakrishna Reddy y","date":"2006-07-30","uploaded":"2008-11-26","license":"by-sa/2.0","caption":"Sankey Tank"},
    {"file":"blr-5585766","title":"Sankey_tank.jpg","author":"Nvvchar","date":"2008-12-26","uploaded":"2008-12-28","license":"by-sa/3.0","caption":"View across the tank"}
  ],
  ulsoor:[
    {"file":"blr-12427114","title":"Ulsoor_lake.jpg","author":"Kalakki at Malayalam Wikipedia","date":"2007-07-16","uploaded":"2010-12-24","license":"by/2.5","caption":"Ulsoor Lake"},
    {"file":"blr-41640064","title":"Ulsoor_lake_(5392337487).jpg","author":"Saad Faruque from Bangalore, India","date":"2011-01-26","uploaded":"2015-07-17","license":"by/2.0","caption":"Lakeside view"}
  ],
  jakkur:[
    {"file":"blr-60954487","title":"Jakkur_lake_and_heronary_.jpg","author":"Ksuryawanshi","date":"2017-03-23","uploaded":"2017-07-12","license":"by-sa/3.0","caption":"Jakkur Lake and heronry"},
    {"file":"blr-138412203","title":"A_walker_in_Jakkur_lake_walkways.jpg","author":"Bharat1","date":"2021-02-21","uploaded":"2023-10-02","license":"by-sa/4.0","caption":"The lakeside path"}
  ],
  madiwala:[
    {"file":"blr-107153024","title":"Madiwala_Lake_West_Side.jpg","author":"Sanjeevengineer","date":"2021-06-25","uploaded":"2021-07-01","license":"by-sa/4.0","caption":"Western shore of Madiwala Lake"},
    {"file":"blr-107153221","title":"Birds_at_Madiwala_Lake.jpg","author":"Sanjeevengineer","date":"2021-06-25","uploaded":"2021-07-01","license":"by-sa/4.0","caption":"Waterbirds on Madiwala Lake"}
  ],
  bellandur:[
    {"file":"blr-52244634","title":"Bellandur_lake_(21559868065).jpg","author":"Ashwin Kumar from Bangalore, India","date":"2015-08-28","uploaded":"2022-11-05","license":"by-sa/2.0","caption":"Bellandur Lake"},
    {"file":"blr-125680089","title":"Bellandur_Lake.jpg","author":"Ashwin Kumar","date":"2018-04-07","uploaded":"2022-11-19","license":"by-sa/2.0","caption":"View across Bellandur"}
  ],
  hebbal:[
    {"file":"blr-5276181","title":"Hebbal_Lake.jpg","author":"V Malik","date":"2008-06-29","uploaded":"2008-11-25","license":"by-sa/2.0","caption":"Hebbal Lake from the airport road"},
    {"file":"blr-125720314","title":"Birds_of_Hebbal_Lake,_Bangalore.jpg","author":"Nagesh Kamath","date":"2008-02-03","uploaded":"2022-11-20","license":"by-sa/2.0","caption":"Birds at Hebbal Lake"}
  ],
  puttenahalli:[
    {"file":"blr-55039049","title":"Puttenahalli_Lake,_JP_Nagar,_Bangalore.jpg","author":"SlowPhoton","date":"2017-01-15","uploaded":"2017-01-15","license":"by-sa/4.0","caption":"Puttenahalli Lake, JP Nagar"}
  ],
  turahalli:[
    {"file":"blr-100624729","title":"Sunrise_at_Turahalli_Forest.jpg","author":"Csyogi","date":"2020-03-06","uploaded":"2021-03-01","license":"by-sa/4.0","caption":"Sunrise over Turahalli"},
    {"file":"blr-107143052","title":"Cycling_Trail_at_Turahalli_Forest.jpg","author":"Sanjeevengineer","date":"2021-06-12","uploaded":"2021-07-01","license":"by-sa/4.0","caption":"Forest trail · historical view, not access advice"}
  ],
  lodhi:[
    photo('148612248','A_path_in_Lodhi_Gardens,_Delhi','A path through the gardens','Slyronit','23 Feb 2014'),
    photo('148612255','Athpulla_bridge,_Lodhi_Gardens,_Delhi','Athpulla bridge','Slyronit','23 Feb 2014')
  ],
  yamuna:[
    photo('6935350','Yamuna_River_with_railway_bridge_in_the_background.JPG','Railway bridge seen from Salimgarh Fort, not the pin','Nvvchar','31 May 2009','by-sa/3.0'),
    photo('163460304','Sasha_India,_Yamuna_river,_view_from_Majnu-ka-tilla','View from Majnu-ka-tilla, not the pin','Sasha India','1 Jan 2008','by/2.0')
  ],
  asola:[photo('154716129','Butterfly_Park,_Asola_Bhati_10','Butterfly Park at Asola Bhati','कृष्ण कान्त शर्मा','25 Sep 2024 (EXIF)')],
  sanjay:[
    photo('1','Sanjay_Lake','A tree-lined stretch of open water','ArmouredCyborg','21 Feb 2016'),
    photo('0-t','Sanjay_Lake,_Delhi','Waterbirds resting in the shade','ArmouredCyborg','21 Feb 2016'),
    photo('2','Sanjay_Lake_-_panoramio','Overhanging branches along the lake','Alexey Komarov','8 Mar 2015','by/3.0'),
    photo('3','Sanjay_Lake_-_panoramio_(1)','A walk along the wooded bank','Alexey Komarov','8 Mar 2015','by/3.0')
  ],
  shamsi:[
    photo('5-t','Hauz-i-Shamsi','The pavilion reflected in the tank','Rangan Datta Wiki','14 Jun 2014'),
    photo('19-t','Pavilion_of_Hauz-i-Shamsi','The approach to the domed pavilion','Rangan Datta Wiki','14 Jun 2014'),
    photo('20-t','Hauz_Shamsi_pavilion_(3701664490)','Across the water in 2009','Varun Shiv Kapur','18 Jun 2009','by/2.0')
  ],
  'hauz-khas':[
    photo('9-t','Beautiful_hauz_khas_lake','A glimpse through lakeside foliage','Abhinaya venkatesan','13 Jun 2017'),
    photo('13','Hauz_Khas_Lake_-_panoramio','Silhouettes on the far shore','cherisam','8 Oct 2011','by-sa/3.0'),
    photo('10','HauzKhas_Lake','Leaves framing a misty sunrise','ßlåçk Pærl','1 Mar 2016')
  ],
  'neela-hauz':[
    photo('18-t','Green_Upside_Down','Reflections at the edge of the lake','Pushpeshpant.10','21 May 2017'),
    photo('21-t','The_shadow_of_the_green','The lake from below the bridge','Pushpeshpant.10','13 May 2017'),
    photo('22-t','Green_Water','Looking towards Sanjay Van from the bridge','Pushpeshpant.10','25 May 2017')
  ]
};
