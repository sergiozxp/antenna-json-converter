"""CLI experimental de conversión al esquema NEC2CG v1."""
import argparse
import datetime
import json
import math
from pathlib import Path
from converters import nec, mininec

ENGINES={"nec2":("nec2c",nec.parse,"nec2c .out"),"momwire-nec2":("momwire",nec.parse,"nec2c .out"),"razor2p":("momwire-razor2p",nec.parse,"NEC-5 .out"),"bs2":("momwire-bs2",nec.parse,"NEC-5 .out"),"mininec":("mininec",mininec.parse,"MININEC salida de texto")}

def convert(text, engine, filename, reference=None, z0=50):
    if not math.isfinite(z0) or z0<=0:
        raise ValueError("Impedancia de referencia inválida")
    name,parse,fmt=ENGINES[engine]
    blocks=parse(text)
    fs=[b["frequency"] for b in blocks]
    if len(set(fs))!=len(fs):
        raise ValueError("Frecuencias duplicadas: bloques múltiples no admitidos")
    if any(not math.isfinite(x) or x<=0 for x in fs):
        raise ValueError("Frecuencia inválida")
    points=[{k:p[k] for k in ("thetaDeg","phiDeg")} for p in blocks[0]["points"]]
    keys=[(p["thetaDeg"],p["phiDeg"]) for p in points]
    if len(set(keys))!=len(keys):
        raise ValueError("Patrones múltiples o ángulos duplicados")
    def peak(b):
        return max((p for p in b["points"] if p["gainDb"] is not None), key=lambda p:p["gainDb"],default=None)
    for b in blocks:
        if [(p["thetaDeg"],p["phiDeg"]) for p in b["points"]]!=keys:
            raise ValueError("Mallas angulares distintas; no se interpolan")
        if any(not math.isfinite(x) for x in b["impedance"]):
            raise ValueError("Impedancia no finita")
    center=(min(fs)+max(fs))/2
    ref=min(blocks,key=lambda b:abs(b["frequency"]-(center if reference is None else reference)))
    p=peak(ref)
    th=sorted({a for a,b in keys}); ph=sorted({b for a,b in keys})
    rp=dict(index=0,raw=None,nTheta=len(th),nPhi=len(ph),thetaStart=min(th),thetaStop=max(th),thetaStep=th[1]-th[0] if len(th)>1 else None,phiStart=min(ph),phiStop=max(ph),phiStep=ph[1]-ph[0] if len(ph)>1 else None,supported=len(keys)==len(th)*len(ph),kind="Patrón extraído")
    return dict(schemaVersion=1,savedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),name=Path(filename).stem,description="",installationHeightM=None,
        geometryHeights=dict(referencePlaneZ_M=None,minimumWireZ_M=None,maximumWireZ_M=None,feedpointZ_M=None,heightsAreAboveGroundPlane=None,referenceDefinition="No extraído"),
        engine=dict(name=name,version=None,versionEvidence="No extraída",numericPrecision="Precisión impresa por el motor",gainType="dBi",gainTypeNote="Ganancia total impresa"),
        angleConvention=dict(thetaZero="cenit (+Z)",thetaNinety="horizonte",phiZero="+X; convención NEC"),
        groundModel=dict(cards=[],modelTypeCodes=[],description=None),wireLoss=dict(included=None,sigmaSPerM=None,source="No extraído"),conductorMaterials=[],notes="Conversión experimental; metadatos no extraídos quedan nulos.",fileName=filename,sourceText="",nativeOutput=dict(format=fmt,fileName=filename,embedded=False,engineSelectedByUser=engine),
        cards=dict(FR=[],GN=[],GE=[],RP=[rp],LD=[]),
        patternSeries=dict(format="nec2c-pattern-series-v2",points=points,frequencies=[dict(frequencyMHz=b["frequency"],gainDb=[p["gainDb"] for p in b["points"]]) for b in blocks]),
        theoreticalCenterFrequencyMHz=center,referenceFrequencyMHz=ref["frequency"],impedanceReferenceOhm=z0,
        frequencies=[dict(frequencyMHz=b["frequency"],resistanceOhm=b["impedance"][0],reactanceOhm=b["impedance"][1]) for b in blocks],
        metrics=[dict(frequencyMHz=b["frequency"],maximumGainDb=peak(b)["gainDb"] if peak(b) else None,efficiencyPercent=None,inputPowerW=None,radiatedPowerW=None,structureLossW=None,networkLossW=None) for b in blocks],
        maximumGainAtReference=p["gainDb"] if p else None,maximumDirectionAtReference=dict(thetaDeg=p["thetaDeg"] if p else None,phiDeg=p["phiDeg"] if p else None,elevationDeg=90-p["thetaDeg"] if p else None,polarization=None),
        frontBack=dict(defined=False,frontAzimuthDeg=None,elevationDeg=None,valueDb=None),
        pattern=dict(status="available",rpIndex=0,rp=rp,frequencyMHz=ref["frequency"],thetaDeg=th,phiDeg=ph,points=ref["points"]))

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--engine",choices=ENGINES,required=True)
    ap.add_argument("input",type=Path); ap.add_argument("output",type=Path)
    ap.add_argument("--reference",type=float); ap.add_argument("--z0",type=float,default=50)
    a=ap.parse_args()
    try:
        if a.input.resolve()==a.output.resolve():
            raise ValueError("Entrada y salida deben ser distintas")
        d=convert(a.input.read_text(encoding="latin-1"),a.engine,a.input.name,a.reference,a.z0)
        a.output.write_text(json.dumps(d,ensure_ascii=False,allow_nan=False,separators=(",",":")),encoding="utf-8")
    except (OSError,ValueError) as exc:
        ap.exit(1,f"Error: {exc}\n")

if __name__=="__main__":
    main()
