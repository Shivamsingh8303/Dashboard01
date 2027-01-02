// The heading of every page except Home, with the same cloth as the Home page. Draw it with a new key for a new page: the cloth then rolls out again.
import { ArrowLeft } from "lucide-react";
import { SMALL, ZIGZAG } from "./home/HomeArt";
import "./page-banner.css";

export default function PageBanner({ title, text, icon: Icon, colour, onBack }) {
  return (
    <div className="pb">
      <div className="pb-art" aria-hidden="true"><div className="pb-cloth"><i style={{ backgroundImage: SMALL }} /><b style={{ backgroundImage: ZIGZAG }} /></div></div>
      {onBack && <button type="button" className="pb-back lk-back" onClick={onBack} aria-label="Back" title="Back"><ArrowLeft size={20} aria-hidden="true" /></button>}
      {Icon && <span className="pb-icon" style={{ color: colour }} aria-hidden="true"><Icon size={22} /></span>}
      <div className="pb-copy"><h1>{title}</h1>{text && <p>{text}</p>}</div>
    </div>
  );
}
