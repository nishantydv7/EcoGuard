// Inputs stay separate: public captions, coarse verified areas, fictional examples.
function relevance(row){
  // Editorial placement within simulated examples only, not evidence or engagement.
  if(row.demo&&row.video)return 2;
  if(row.demo)return row.type==='Issue'?Number(['drain','street','glass'].includes(row.scene)):Number(!!row.resourceId);
  if(row.counts){
    if(row.counts['verified · illegal dumping'])return 3;
    if(row.counts['verified · garbage'])return 2;
    return 1;
  }
  return Number(!!row.images?.length)+Number(!!row.area);
}
export function ranked(rows,mode,demo=false){
  return rows.filter(row=>demo?row.demo===true:!row.demo&&!row.synthetic&&
    (row.counts?Number.isFinite(row.lat)&&Number.isFinite(row.lon)&&Object.keys(row.counts).some(k=>/^(verified|resolved) · (illegal dumping|garbage)$/.test(k)&&row.counts[k]>0):
      row.demo===false&&row.status==='approved')).sort((a,b)=>
    (mode==='Priority'?relevance(b)-relevance(a):0)||
    (b.date||'').localeCompare(a.date||'')||
    // The public area API already orders cells by most recent submission.
    String(a._id||a.title||'').localeCompare(String(b._id||b.title||'')));
}

// Preserve priority within each kind without using simulated signals to rank real posts.
function alternate(rows,first){
  const left=rows.filter(first),right=rows.filter(row=>!first(row));
  const result=[];
  for(let i=0;i<Math.max(left.length,right.length);i++){
    if(left[i])result.push(left[i]);
    if(right[i])result.push(right[i]);
  }
  return result;
}
export function mixedFeed(publicRows,examples){
  const real=ranked(publicRows,'Priority');
  const demos=ranked(examples.filter(r=>['Contribution','Issue'].includes(r.type)),'Priority',true);
  const mix=rows=>alternate(rows,r=>Boolean(r.counts||r.type==='Issue')===Boolean(rows[0].counts||rows[0].type==='Issue'));
  return [...mix(demos.filter(r=>r.video)),
    ...alternate([...mix(real),...mix(demos.filter(r=>!r.video))],r=>!r.demo)];
}
