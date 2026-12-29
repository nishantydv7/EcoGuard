import Directory from "./DemoCommunity";
import Analytics from "./Analytics";
import { Compass, Sprout, Wind, Trees, Map, ChartNoAxesCombined, ClipboardPlus, ArrowRight } from 'lucide-react';
const features = [
  ['map',Map,'My Air & Water','Explore air and water quality in your city.'],
  ['nature',Trees,'Nature Explorer','Discover parks, lakes and wildlife.'],
  ['analytics',ChartNoAxesCombined,'Analytics','Compare air, water and weather records.'],
  ['reports',ClipboardPlus,'My Contributions','Report issues, share actions and track reviews.']
];
function Page({title,subtitle,children}){
  return <main className="page"><div className="eco-hero"><h1>{title}</h1><p>{subtitle}</p></div>{children}</main>
}
export default function Pages({page}){
  if(page==='home')return <Page title="Explore your environment" subtitle="Check local conditions, discover nature and take part in conservation.">
    <div className="cards">{features.map(([key,Icon,title,copy])=><a href={'#'+key} key={key} aria-label={title}><i><Icon aria-hidden="true"/></i><h2>{title}</h2><p>{copy}</p><ArrowRight/></a>)}</div>
    <a className="meet" href="#community">Explore Community Actions <ArrowRight size={18}/></a>
    <section id="about" className="mission">
      <div><small>01 / OUR MISSION</small><h2>Why EcoGuard?</h2>
        <p>What does a grey marker mean? Is that lake reading from today or last summer? EcoGuard brings scattered local records together and shows when, where and how they were collected.</p>
        <p>Check conditions near you, learn about local habitats and decide where your time can help. Missing data stays visible.</p>
      </div>
      <div className="city-art" aria-hidden="true"><Wind/><Trees/><Sprout/></div>
    </section>
    <section className="steps">
      <small>02 / FROM DATA TO ACTION</small><h2>How EcoGuard Works</h2>
      <div>{[
        [Compass,'Discover','Find nearby monitoring stations in My Air & Water. Visit Nature Explorer to meet the plants and wildlife of local parks and wetlands.'],
        [ChartNoAxesCombined,'Understand','Compare historical air and weather in Analytics. Read water samples by site and date, and check how much evidence is available.'],
        [Sprout,'Act','Share a conservation activity, leave a responsible visitor review or report a waste issue in Delhi. Track your submissions privately.']
      ].map(([Icon,title,copy])=><div key={title}><Icon aria-hidden="true"/><h3>{title}</h3><p>{copy}</p></div>)}</div>
    </section>
    <section className="invitation">
      <small>03 / GET INVOLVED</small><h2>A Greener City Starts With Us</h2>
      <p>Start with a place you know. Read its story, check the conservation guidance or share how you helped.</p>
      <div><a href="#nature">Explore nature</a><a href="#reports">My Contributions →</a></div>
    </section>
    <footer className="home-footer">
      <strong>EcoGuard</strong><a href="#home" onClick={()=>window.scrollTo(0,0)}>Back to top ↑</a>
      <details><summary>About &amp; data sources</summary>
        Independent portfolio prototype, not a government service. Historical air: OpenAQ, CPCB methodology. Live pollutants: CPCB via data.gov.in. Water: NWMP via OGD India and KSPCB via OpenCity. Weather: Open-Meteo. Maps: OpenStreetMap. See each view for dates, gaps and attribution.
      </details>
      <span>Delhi &amp; Bengaluru · Local portfolio pilot</span>
    </footer>
  </Page>
  if(page==="community")return <Directory/>;
  if(page==="analytics")return <Analytics/>;
  return null;
}
