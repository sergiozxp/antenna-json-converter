"""CLI experimental de conversión al esquema NEC2CG v1."""
import argparse
import datetime
import json
import math
from pathlib import Path
from converters import nec, mininec, momwire_api
from converters.deck import deck_cards, mininec_deck_cards

VERSION="0.3.1"  # debe coincidir con js/package.json y js/src/version.mjs (lo comprueba una prueba)
API_ENGINE="momwire-api-3"

# clave -> (nombre en el JSON, analizador, formato nativo, lector de versión)
ENGINES={"nec2":("nec2c",nec.parse,"nec2c .out",nec.listing_version),"momwire-nec2":("momwire",nec.parse,"nec2c .out",nec.listing_version),"razor2p":("momwire-razor2p",nec.parse,"NEC-5 .out",nec.listing_version),"bs2":("momwire-bs2",nec.parse,"NEC-5 .out",nec.listing_version),"mininec":("mininec",mininec.parse,"MININEC salida de texto",lambda text:None)}

def normalize_newlines(text):
    """sourceText siempre con saltos LF, sin importar cómo se haya leído el deck."""
    return text.replace("\r\n","\n").replace("\r","\n")

def engine_info(listing, engine_meta, origin="el listado", evidence=None):
    """Versión del motor y su evidencia. engine_meta (del ejecutor) manda sobre el listado (o la salida)."""
    note=""
    meta_ver=(engine_meta or {}).get("version")
    if listing:
        l_ver=listing["version"]
        l_ev=evidence or "Línea de cabecera del listado: "+repr(listing["line"])
    else:
        l_ver=None; l_ev="No extraída"
    if meta_ver:
        sha=(engine_meta or {}).get("sha256")
        ev="Informada por el ejecutor local"+(" (SHA-256 del motor verificado: "+sha+")" if sha else "")
        if l_ver and l_ver!=meta_ver:
            note=" Discrepancia: "+origin+" indica versión "+l_ver+" y el ejecutor informó "+meta_ver+"."
        return meta_ver,ev,note
    return l_ver,l_ev,note

def convert(text, engine, filename, reference=None, z0=50, saved_at=None, source_text="", engine_meta=None):
    if not math.isfinite(z0) or z0<=0:
        raise ValueError("Impedancia de referencia inválida")
    name,parse,fmt,read_version=ENGINES[engine]
    blocks=parse(text)
    version,version_evidence,version_note=engine_info(read_version(text),engine_meta)
    dc=(mininec_deck_cards(normalize_newlines(source_text)) if engine=="mininec" else None) or deck_cards(normalize_newlines(source_text))
    return _assemble(blocks,name,fmt,engine,version,version_evidence,version_note,filename,reference,z0,saved_at,source_text,dc)

def _assemble(blocks, name, fmt, engine, version, version_evidence, version_note, filename, reference, z0, saved_at, source_text, dc):
    fs=[b["frequency"] for b in blocks]
    if any(not math.isfinite(x) or x<=0 for x in fs):
        raise ValueError("Frecuencia inválida")
    pattern_blocks=[b for b in blocks if b["points"]]
    pattern_source=pattern_blocks[0] if pattern_blocks else None
    points=[{k:p[k] for k in ("thetaDeg","phiDeg")} for p in pattern_source["points"]] if pattern_source else []
    keys=[(p["thetaDeg"],p["phiDeg"]) for p in points]
    if len(set(keys))!=len(keys):
        raise ValueError("Patrones múltiples o ángulos duplicados")
    def peak(b):
        return max((p for p in b["points"] if p["gainDb"] is not None), key=lambda p:p["gainDb"],default=None)
    for b in blocks:
        if b["points"] and [(p["thetaDeg"],p["phiDeg"]) for p in b["points"]]!=keys:
            raise ValueError("Mallas angulares distintas; no se interpolan")
        if b["impedance"] is None or any(not math.isfinite(x) for x in b["impedance"]):
            raise ValueError("Impedancia no finita")
    center=(min(fs)+max(fs))/2
    ref=min(pattern_blocks or blocks,key=lambda b:abs(b["frequency"]-(center if reference is None else reference)))
    p=peak(ref)
    th=sorted({a for a,b in keys}); ph=sorted({b for a,b in keys})
    rp=dict(index=0,raw=None,nTheta=len(th),nPhi=len(ph),thetaStart=min(th) if th else None,thetaStop=max(th) if th else None,thetaStep=th[1]-th[0] if len(th)>1 else None,phiStart=min(ph) if ph else None,phiStop=max(ph) if ph else None,phiStep=ph[1]-ph[0] if len(ph)>1 else None,supported=bool(keys) and len(keys)==len(th)*len(ph),kind="Patrón extraído")
    return dict(schemaVersion=1,savedAt=saved_at if saved_at is not None else datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00","Z"),name=Path(filename).stem,description="",installationHeightM=None,
        geometryHeights=dict(referencePlaneZ_M=None,minimumWireZ_M=None,maximumWireZ_M=None,feedpointZ_M=None,heightsAreAboveGroundPlane=None,referenceDefinition="No extraído"),
        engine=dict(name=name,version=version,versionEvidence=version_evidence,numericPrecision="Precisión impresa por el motor",gainType="dBi",gainTypeNote="Ganancia total impresa"),
        angleConvention=dict(thetaZero="cenit (+Z)",thetaNinety="horizonte",phiZero="+X; convención NEC"),
        groundModel=dict(cards=dc["ground"],modelTypeCodes=[c["values"][0] if c["values"] else None for c in dc["ground"]],description=blocks[0]["environment"]),wireLoss=dict(included=None,sigmaSPerM=None,source="No extraído"),conductorMaterials=[dict(cardType=c["values"][0] if c["values"] else None,conductivitySPerM=c["values"][4] if len(c["values"])>4 and c["values"][0]==5 else None,card=c) for c in dc["LD"]],notes="Conversión experimental; metadatos no extraídos quedan nulos."+version_note,fileName=filename,sourceText=normalize_newlines(source_text),nativeOutput=dict(format=fmt,fileName=filename,embedded=False,engineSelectedByUser=engine),
        cards=dict(FR=dc["FR"],GN=dc["GN"],GE=dc["GE"],RP=dc["RP"] or [rp],LD=dc["LD"]),
        patternSeries=dict(format="nec2c-pattern-series-v2",points=points,frequencies=[dict(frequencyMHz=b["frequency"],gainDb=[p["gainDb"] for p in b["points"]] if b["points"] else []) for b in blocks]),
        theoreticalCenterFrequencyMHz=center,referenceFrequencyMHz=ref["frequency"],impedanceReferenceOhm=z0,
        frequencies=[dict(frequencyMHz=b["frequency"],resistanceOhm=b["impedance"][0],reactanceOhm=b["impedance"][1]) for b in blocks],
        metrics=[dict(frequencyMHz=b["frequency"],maximumGainDb=peak(b)["gainDb"] if peak(b) else None,efficiencyPercent=b.get("power",{}).get("efficiencyPercent"),inputPowerW=b.get("power",{}).get("inputPowerW"),radiatedPowerW=b.get("power",{}).get("radiatedPowerW"),structureLossW=b.get("power",{}).get("structureLossW"),networkLossW=b.get("power",{}).get("networkLossW")) for b in blocks],
        maximumGainAtReference=p["gainDb"] if p else None,maximumDirectionAtReference=dict(thetaDeg=p["thetaDeg"] if p else None,phiDeg=p["phiDeg"] if p else None,elevationDeg=90-p["thetaDeg"] if p else None,polarization=None),
        frontBack=dict(defined=False,frontAzimuthDeg=None,elevationDeg=None,valueDb=None),
        pattern=dict(status="available" if ref["points"] else "unavailable",rpIndex=0,rp=(dc["RP"][0] if dc["RP"] else rp),frequencyMHz=ref["frequency"],thetaDeg=th,phiDeg=ph,points=ref["points"]))

def convert_momwire_api(model, result, filename, reference=None, z0=None, saved_at=None, engine_meta=None):
    """Entrada JSON de Momwire + resultados momwire-api-3 -> JSON de NEC2CG. z0=None usa reference_ohm de los resultados."""
    blocks,info=momwire_api.parse(model,result)
    if z0 is None:
        z0=result.get("reference_ohm",50)
    if isinstance(z0,bool) or not isinstance(z0,(int,float)) or not math.isfinite(z0) or z0<=0:
        raise ValueError("Impedancia de referencia inválida")
    ver=result.get("momwire_version")
    listing=dict(version=ver,line=None) if ver else None
    version,version_evidence,version_note=engine_info(listing,engine_meta,"la salida","Campo momwire_version de la salida momwire-api-3")
    solver=result.get("solver")
    if not isinstance(solver,str) or not solver:
        raise ValueError("Los resultados no indican el solver")
    dc=deck_cards(info["deck"])
    d=_assemble(blocks,"momwire-"+solver,"momwire-api-3 JSON",API_ENGINE,version,version_evidence,version_note,filename,reference,float(z0),saved_at,momwire_api.source_text(model),dc)
    d["geometryHeights"]=momwire_api._geometry(model,info["kind"])
    d["wireLoss"]=momwire_api.wire_loss(model)
    d["notes"]=momwire_api.notes(model,result,blocks)+version_note
    d["engine"]["numericPrecision"]="Valores de la API directa sin redondear"
    d["engine"]["gainTypeNote"]="Ganancia total de la API directa; -200 dB (ganancia nula) se guarda como null"
    return d

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--engine",choices=[*ENGINES,API_ENGINE],required=True)
    ap.add_argument("--model",type=Path,help="solo con momwire-api-3: JSON de entrada del modelo (el que lee momwire_api.py)")
    ap.add_argument("input",type=Path); ap.add_argument("output",type=Path)
    ap.add_argument("--reference",type=float); ap.add_argument("--z0",type=float,default=None,help="ohmios (por defecto 50; con momwire-api-3, reference_ohm de los resultados)")
    ap.add_argument("--deck",type=Path,help="deck de entrada (.nec/.txt) para guardar como sourceText")
    ap.add_argument("--meta",type=Path,help="JSON con version/sha256 del motor informados por el ejecutor")
    ap.add_argument("--saved-at",help="marca de tiempo fija (pruebas reproducibles)")
    a=ap.parse_args()
    try:
        if a.input.resolve()==a.output.resolve():
            raise ValueError("Entrada y salida deben ser distintas")
        if (a.engine==API_ENGINE)!=(a.model is not None):
            raise ValueError("--model es obligatorio con momwire-api-3 y solo se admite con él")
        if a.engine==API_ENGINE and a.deck:
            raise ValueError("--deck no se usa con momwire-api-3: la entrada se pasa con --model")
        src=a.deck.read_text(encoding="latin-1") if a.deck else ""
        meta=json.loads(a.meta.read_text(encoding="utf-8")) if a.meta else None
        if a.engine==API_ENGINE:
            d=convert_momwire_api(json.loads(a.model.read_text(encoding="utf-8")),json.loads(a.input.read_text(encoding="utf-8")),a.input.name,a.reference,a.z0,a.saved_at,meta)
        else:
            d=convert(a.input.read_text(encoding="latin-1"),a.engine,a.input.name,a.reference,50 if a.z0 is None else a.z0,a.saved_at,src,meta)
        a.output.write_text(json.dumps(d,ensure_ascii=False,allow_nan=False,separators=(",",":")),encoding="utf-8")
    except (OSError,ValueError,KeyError) as exc:  # json.JSONDecodeError es ValueError
        ap.exit(1,f"Error: {exc}\n")

if __name__=="__main__":
    main()
