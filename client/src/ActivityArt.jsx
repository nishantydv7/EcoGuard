import DemoClip from './DemoClip';
// Illustrative scenes only. No link to a person's identity or a recorded incident.
export default function ActivityArt({row,expanded=false}){
  if(row.demo&&row.video)return <DemoClip row={row} expanded={expanded}/>;
  const pair=expanded&&['overflow','litter'].includes(row.scene);
  const photo=(n,label)=> <img loading="lazy" src={'/api/community/images/'+row.postId+'/'+n} alt={'AI simulation: '+row.title+label}/>;
  return <figure className="story-picture">
    {pair?<div className="story-pair"><div>{photo(0,' before')}Before</div><div>{photo(1,' after')}After</div></div>:photo(0,'')}
    <figcaption>Demo · AI-generated simulation, not evidence</figcaption>
  </figure>;
}
