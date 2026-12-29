// Illustrative scenes only. No link to a person's identity or a recorded incident.
const issues={Khushi:14,Nidhi:12,Priya:16,Meera:25,Ajay:17,Dev:24,Ananya:19,Kavya:21,
  Latha:16,Sneha:22,Rohan:12,Manoj:26,Ravi:18,Asha:14,Sunita:27,Geetha:20,Kabir:21,
  Arun:23,Prakash:28,Pragati:29};
const activities={bins:0,paper:1,lake:2,birds:3,bags:4,park:5,compost:6,cups:7,tree:8};
const local={bhalswa:0,'hauz-khas':11,hebbal:2,puttenahalli:11,'neela-hauz':10,turahalli:9,yamuna:10,bellandur:19};
export default function ActivityArt({row,expanded=false}){
  if(row.demo&&row.video)return <figure className={'story-picture demo-clip'+(expanded?' expanded':'')}>
    <video aria-label={row.title+' · AI-generated demo'} controls={expanded} playsInline preload="metadata"
      src={'/api/demo-media/'+row.video+'.mp4#t=0.1'}/>
    <figcaption>{!expanded&&'▶ Open to play · '}AI-generated demo simulation · Not evidence</figcaption>
  </figure>;
  const issue=row.type==='Issue';
  const index=issue?issues[row.author.name]:local[row.resourceId]??activities[row.scene];
  const pair=expanded&&['overflow','litter'].includes(row.scene);
  const photo=(n,label)=> <img loading="lazy" src={'/simulated/'+n+'.webp'} alt={'AI simulation: '+row.title+label}/>;
  return <figure className="story-picture">
    {pair?<div className="story-pair"><div>{photo(index,' before')}Before</div><div>{photo(index+1,' after')}After</div></div>:photo(index,'')}
    <figcaption>Demo · AI-generated simulation, not evidence</figcaption>
  </figure>;
}
