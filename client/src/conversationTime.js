// Compare local calendar days, not elapsed 24-hour intervals across DST.
export function conversationTime(value,now=new Date()){
  if(!value)return '';
  const at=new Date(value);
  if(!Number.isFinite(+at))return '';
  if(at.toDateString()===now.toDateString()){
    return at.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',hour12:true});
  }
  const yesterday=new Date(now);
  yesterday.setDate(now.getDate()-1);
  if(at.toDateString()===yesterday.toDateString())return 'Yesterday';
  return at.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:at.getFullYear()===now.getFullYear()?undefined:'numeric'});
}
