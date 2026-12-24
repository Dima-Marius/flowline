import * as React from 'react'
const paths:Record<string,string>={
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 split:'M3 12h4q4 0 6-5l1-2h7m-3-3 3 3-3 3M7 12q4 0 6 5l1 2h7m-3-3 3 3-3 3',
 spark:'M10 3c0 6 2 9 8 9-6 0-8 3-8 9 0-6-2-9-8-9 6 0 8-3 8-9ZM19 2v6m-3-3h6m-3 12v4m-2-2h4',
 down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6', arrow:'M4 12h16m-6-6 6 6-6 6',
 close:'m6 6 12 12M6 18 18 6', plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 undo:'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v2',redo:'m15 5 5 5-5 5m5-5H10a6 6 0 0 0-6 6v2',
 export:'M12 3v12M7 10l5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 upload:'M12 16V3M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 flow:'M3 5c10 0 8 14 18 14M3 19c10 0 8-14 18-14M3 12h4m10 0h4',
 network:'M14 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M7 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M22 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M10 7 6 16m7-9 5 9M7 18h10',
 data:'M20 5.5c0 4.7-16 4.7-16 0s16-4.7 16 0Zm0 0v13c0 4.7-16 4.7-16 0v-13M4 12c0 4.7 16 4.7 16 0',
 table:'M4 4h16v16H4zM4 9h16M4 14h16M10 9v11',
 edit:'m15 5 4 4M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z',
 fit:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M10 10h4v4h-4z',
 expand:'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6',
 shrink:'M10 4v6H4m16 0h-6V4M4 14h6v6m4 0v-6h6',
 learn:'M3 5q5-2 9 1 4-3 9-1v14q-4-2-9 1-4-3-9-1ZM12 6v14',
 folder:'M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2ZM3 10h18',
 check:'m4 12 5 5L20 6',
 link:'M10 13a4.5 4.5 0 0 0 7 0l3-3a4.5 4.5 0 1 0-6-6l-2 2m2 5a4.5 4.5 0 0 0-7 0l-3 3a4.5 4.5 0 1 0 6 6l2-2',
 dot:'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0Z',
 music:'M9 17V5l12-2v12M9 8l12-2M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Zm12-2a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Z',
 Metro:'M5 16V6q0-3 3-3h8q3 0 3 3v10q0 2-2 2H7q-2 0-2-2Zm0-5h14m-7 0V6M5 6h14M8 15h.5m7 0h.5M9 18l-3 3m9-3 3 3',
 Taxi:'M4 11l2-5h12l2 5m-8-5V3m-2 0h4M5 11h14q2 0 2 2v5H3v-5q0-2 2-2Zm0 7v2m14-2v2M6 14.5h2m8 0h2',
 Bike:'M9 16a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm14 0a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM5 16l5-8h6l-5 8H5Zm6 0L8 6H6M19 16 15 4h4',
 'Main stage':'M3 21V6l9-3 9 3v15M3 9h18M1 21h22M8 9v3m8-3v3M7 17h10v4',
 'Indie tent':'m2 20 12-17m8 17L10 3M5 20h14M8 20l4-7 4 7',
 Pizza:'M3 21 9 3q9 2 12 12Zm5-14q7 1 9 9M10 12l.3.2m1.7 3 .3.1',
 Home:'m3 11 9-8 9 8m-16-2v12h14V9M10 21v-7h4v7',
 Afterparty:'M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10ZM17 3v6m-3-3h6',
 cafe:'M3 9h14v6q0 5-5 5H8q-5 0-5-5ZM17 10h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2',
 travel:'m3 9 8 1 6-6q2-2 4-1 1 2-1 4l-6 6 1 8-2 1-3-6-4 3H3l2-3 3-3-6-3Z',
 video:'M3 6h13v13H3zM16 10l6-3v11l-6-4',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 16v-5m0-3v.2',
 swap:'M4 8h16l-4-4M20 16H4l4 4',
 bars:'M4 6h16M4 11h16M4 15h16M4 18h16',
 panel:'M3 4h18v16H3zM14 4v16',
}
export function Glyph({name}:{name:string}){
  return <path d={paths[name]||paths.dot} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
}
export function I({name,size=17}:{name:string;size?:number}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><Glyph name={name}/></svg>
}
export function Logo(){
  return <svg width="31" height="31" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M3 6h6c9 0 8 20 18 20h2" stroke="#a397ff" strokeWidth="5.6" strokeLinecap="round"/>
    <path d="M3 26h6c9 0 8-20 18-20h2" stroke="#6544ed" strokeWidth="5.6" strokeLinecap="round"/>
    <path d="M3 16h4m18 0h4" stroke="#6544ed" strokeWidth="5.6" strokeLinecap="round"/>
  </svg>
}
export const sampleIcon:Record<string,string>={festival:'music',creator:'video',album:'music',travel:'travel',cafe:'cafe',video:'video'}
