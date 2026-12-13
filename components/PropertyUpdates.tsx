import Link from "next/link";
import { BriefSection } from "@/app/daily-brief/BriefReader";
import { getPropertySections, type Department } from "@/lib/propertyUpdates";

export async function PropertyUpdates({department}:{department:Department}) {
  const {groups,edition,briefEdition,snapshot}=await getPropertySections(department);
  return (
    <section className="section-block" aria-label={department+" property updates"}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">{edition ? "Property updates · "+edition+" ET" : "Property updates unavailable"}</p>
          <h2>{department==="Intelligence" ? "Business intelligence" : department+" by property"}</h2>
        </div>
        {department==="Finance" ? <a href="#courtney-cash">Monthly owner statements ↓</a> :
          ["Mortgage","Expenses"].includes(department) ? <Link href="/rent-collection#courtney-cash">Owner cash history</Link> : null}
      </div>
      {groups.map(({property,rows,briefRows})=>{
        if(!rows.length && !briefRows.length) return property==="Portfolio" ? null : (
          <p key={property}><b>{property}</b> · No verified {department.toLowerCase()} update available.</p>
        );
        const briefing=briefRows.length>0 && <BriefSection title={property+" · "+(snapshot?"Saved brief":"Brief")+" "+briefEdition+" ET"} rows={briefRows} />;
        return <div key={property}>
          {rows.length>0 && <BriefSection title={property} rows={rows} />}
          {rows.length>0 && briefing && briefEdition && edition && briefEdition<edition ?
            <details><summary>Earlier brief · {property} · {briefEdition} ET</summary>{briefing}</details> : briefing}
        </div>;
      })}
    </section>
  );
}
