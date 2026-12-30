globalThis.TeacherTools=(()=>{
  function command(text){
    const m=String(text).trim().match(/^board command[:, ]+(?:add )?table (?:with )?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) rows? (?:and )?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) columns?[.!]?$/i);
    if(!m)return null;
    const names=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
    const n=v=>Number(v)||names.indexOf(v.toLowerCase());
    const rows=n(m[1]),columns=n(m[2]);
    return rows>=1&&rows<=12&&columns>=1&&columns<=12?{type:'table',rows,columns}:null;
  }
  return {command};
})();
