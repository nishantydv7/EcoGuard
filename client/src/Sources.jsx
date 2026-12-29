import {BookOpen} from 'lucide-react';
import './sources.css';

export default function Sources({children}){
  return <div className="source-list" role="group" aria-label="Sources">
    <strong><BookOpen size={15} aria-hidden="true"/>Sources</strong>
    {children}
  </div>;
}
