export function pilotFixture(){
  const claim=(chunkId,text)=>({chunkId,sourceId:chunkId.split(':')[0],text});
  return {
    discover:[claim('sl-ncr:maps','Survey maps showed a floodplain depression as early as 1911.'),
      claim('sl-duac:origins','DDA later developed the park, which opened in 1982.')],
    challenges:[claim('sl-ncr:oxygen','The plan linked sewage inflows with low oxygen levels.'),
      claim('sl-study:sampling','In January 2020, researchers sampled water at 10 sites.')],
    protect:[claim('sl-ncr:habitat','Give birds space when watching their habitat.'),
      claim('sl-duac:paths','Take waste home after walking by the lake.')]
  };
}
