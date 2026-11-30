// Copia literal de funciones de NEC2CG (index.html publicado, 2026-11-30): comparisonValidateResultData, comparisonCompatibility y sus auxiliares (comparisonFinite, comparisonArraysEqual, comparisonFrEqual, comparisonGnEqual, comparisonRpEqual).
// SOLO para pruebas: verifica que el JSON del conversor lo acepta y compara como el JSON propio de NEC2CG. No editar.
function comparisonFinite(value){
  return value!==null&&value!==undefined&&value!==""&&Number.isFinite(Number(value));
}
function comparisonArraysEqual(first,second,epsilon=0.000001){
  if(!Array.isArray(first) || !Array.isArray(second) || first.length !== second.length) return false;
  return first.every((value,index) => {
    const a = Number(value), b = Number(second[index]);
    return Number.isFinite(a) && Number.isFinite(b) ? Math.abs(a-b) <= epsilon : String(value) === String(second[index]);
  });
}
function comparisonFrEqual(first,second){
  return first.length === second.length && first.every((row,index) => comparisonArraysEqual(row.values,second[index].values));
}
function comparisonGnEqual(first,second){
  return first.length === second.length && first.every((line,index) => line === second[index]);
}
function comparisonRpEqual(first,second){
  return first.length === second.length && first.every((row,index) => {
    const other = second[index];
    return row.raw === other.raw;
  });
}
function comparisonValidateResultData(data){
  if(!data||typeof data!=="object"||data.schemaVersion!==1) throw new Error("Versión de esquema no compatible; se esperaba schemaVersion 1.");
  if(!Array.isArray(data.frequencies)||!data.frequencies.length) throw new Error("Falta el arreglo frequencies o está vacío.");
  const invalidFrequency=data.frequencies.find(row=>!row||!comparisonFinite(row.frequencyMHz)||!comparisonFinite(row.resistanceOhm)||!comparisonFinite(row.reactanceOhm));
  if(invalidFrequency) throw new Error("frequencies debe contener frecuencia, resistencia y reactancia numéricas en cada fila.");
  const series=data.patternSeries;
  if(series!==undefined&&series!==null){
    if(!Array.isArray(series.points)||!Array.isArray(series.frequencies)) throw new Error("patternSeries está incompleto.");
    if(series.format!=="nec2c-pattern-series-v1"&&series.format!=="nec2c-pattern-series-v2") throw new Error("Formato patternSeries no compatible.");
    if(series.points.some(point=>!point||!comparisonFinite(point.thetaDeg)||!comparisonFinite(point.phiDeg))) throw new Error("patternSeries contiene coordenadas angulares inválidas.");
    for(const row of series.frequencies){
      if(!row||!comparisonFinite(row.frequencyMHz)||!Array.isArray(row.gainDb)||row.gainDb.length!==series.points.length) throw new Error("patternSeries contiene una frecuencia sin una serie gainDb válida.");
      if(row.gainDb.some(value=>value!==null&&!comparisonFinite(value))) throw new Error("patternSeries contiene valores de ganancia inválidos.");
    }
  }
  if(data.pattern?.status==="available"&&(!Array.isArray(data.pattern.points)||!data.pattern.points.length)) throw new Error("El patrón de referencia está marcado como disponible, pero no contiene puntos.");
  return data;
}
function comparisonCompatibility(items){
  if(items.length<1) return {errors:["Seleccione al menos un resultado JSON."],warnings:[]};
  if(items.length<2) return {errors:[],warnings:["Hay un solo resultado seleccionado; se muestra sin superposición."]};
  const base=items[0], errors=[], warnings=[];
  items.slice(1).forEach(item=>{
    if(!comparisonFrEqual(base.cards?.FR||[],item.cards?.FR||[])) errors.push(`${item.label||item.name}: el barrido FR difiere.`);
    if(!comparisonGnEqual(base.cards?.GN||[],item.cards?.GN||[])) errors.push(`${item.label||item.name}: el modelo de suelo GN difiere.`);
    if(!comparisonRpEqual(base.cards?.RP||[],item.cards?.RP||[])) warnings.push(`${item.label||item.name}: la malla RP difiere; los patrones no se superpondrán con ese resultado.`);
    if((base.cards?.GE||[]).join("|") !== (item.cards?.GE||[]).join("|")) warnings.push(`Advertencia: ${base.label||base.name} y ${item.label||item.name} usan tarjetas GE distintas.`);
  });
  return {errors,warnings};
}
module.exports={comparisonValidateResultData,comparisonCompatibility};
