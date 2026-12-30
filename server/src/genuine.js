import {ObjectId} from 'mongodb';

export function legacyIds(value=process.env.DEMO_REPORT_IDS){
  if(!value)return [];
  const ids=value.split(',').map(id=>id.trim());
  if(!ids.every(id=>ObjectId.isValid(id)))throw Error('Invalid demo report exclusions');
  return ids.map(id=>new ObjectId(id));
}
export const genuine={synthetic:{$ne:true},demo:{$ne:true},ownerId:{$type:'objectId'}};
