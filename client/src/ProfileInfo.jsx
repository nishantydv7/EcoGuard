export function ProfileInfo({city,bio,interests,joined,counts}){
  return <div className="profile-info">
    {bio&&<p>{bio}</p>}
    {interests&&<p><b>Conservation interests</b> · {interests}</p>}
    <small>{city||''}{city&&joined?' · ':''}{joined?'Joined '+new Date(joined).toLocaleDateString('en',{month:'long',year:'numeric',timeZone:'UTC'}):''}</small>
    {counts&&<div>{Object.entries(counts).map(([label,value])=><span key={label}><b>{value}</b> {value===1?label.slice(0,-1):label}</span>)}</div>}
  </div>
}
