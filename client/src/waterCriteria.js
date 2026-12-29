// Only the Class C rows in these four DPCC tables were reviewed. Fail neutral for new dates.
const reviewed=new Set(['2025-04-07','2025-05-01','2025-06-02','2025-08-05']);
const criteria={
  DO:{min:5,text:'At least 5 mg/L.'},
  BOD:{max:3,text:'No more than 3 mg/L.'},
  pH:{min:6.5,max:8.5,text:'Between 6.5 and 8.5, including both ends.'},
  fecalColiform:{target:500,max:2500,text:'Desirable: up to 500 MPN/100 mL. Maximum: 2,500 MPN/100 mL.'}
};

const lakeRules={DO:{min:4,text:'At least 4 mg/L.'},BOD:criteria.BOD,pH:{min:6,max:9,text:'Between 6 and 9.'}};
const lakeMonth=date=>/^2025-(01|09|11)$/.test(date);
export function assess(date,key,{value,status}){
  const rule=reviewed.has(date)?criteria[key]:lakeMonth(date)?lakeRules[key]:null;
  const criterion=rule?.text||'No verified comparison for this parameter in this selection.';
  const result=(tone,label,reason)=>({tone,label,reason,criterion});
  if(status==='nil')return result('neutral','Reported NIL','The lab printed NIL. It is not a numeric zero and cannot be compared.');
  if(status==='below-detection')return result('neutral','Below detection','There is no exact measured value to compare.');
  if(status!=='recorded'||!Number.isFinite(value))return result('neutral','Missing','No numeric reading is available.');
  if(!rule)return result('neutral','Not classified','The value is shown without a rating.');
  if(value<rule.min)return result('outside','Below minimum','This reading falls below the stated lower limit.');
  if(value>rule.max)return result('outside','Above maximum','This reading exceeds the stated upper limit.');
  if(value>rule.target)return result('warning','Above desirable','This count is above the desirable level but does not exceed the maximum.');
  return result('within',rule.target?'Within desirable level':'Within limit','This reading meets this individual criterion, not necessarily the others.');
}

// Resolve both readings from one row, never from the station's other dates.
export function oxygenPattern(collection,stationId,date){
  if(!stationId||(!reviewed.has(date)&&!lakeMonth(date))||collection.date!==date||
    collection.units?.BOD!=='mg/L'||collection.units?.DO!=='mg/L')return null;
  const sample=collection.items.find(item=>item.id===stationId&&item.date===date);
  const {BOD,DO}=sample?.readings??{};
  if(![BOD,DO].every(r=>r?.status==='recorded'&&Number.isFinite(r.value)&&r.value>=0))return null;
  const limits=lakeMonth(date)?lakeRules:criteria;
  return {
    triggered:BOD.value>limits.BOD.max&&DO.value<limits.DO.min,
    demand:BOD.raw,oxygen:DO.raw,maxDemand:limits.BOD.max,minOxygen:limits.DO.min
  };
}
