
import asyncio
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_async_session, engine
from app.modules.purchase.models import NcmTax
from sqlalchemy.future import select
from sqlmodel import Session

# Data extracted from image
ncm_data = [
    {"ncm_code": "39229000", "ii_rate": 0.144, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Sanitario Higienico"},
    {"ncm_code": "39231090", "ii_rate": 0.144, "ipi_rate": 0.0975, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Organizador de Remédio"},
    {"ncm_code": "39232990", "ii_rate": 0.18, "ipi_rate": 0.15, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Rolos de Saco Plastico"},
    {"ncm_code": "39269090", "ii_rate": 0.18, "ipi_rate": 0.15, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Colchão inflavel, Comedouro Lento"},
    {"ncm_code": "42029200", "ii_rate": 0.35, "ipi_rate": 0.065, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Mochila PET"},
    {"ncm_code": "48239099", "ii_rate": 0.16, "ipi_rate": 0.15, "pis_rate": 0.021, "cofins_rate": 0.1065, "description": "Canudos de Papel"},
    {"ncm_code": "54024910", "ii_rate": 0.02, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.1065, "description": "Linha de Pesca"},
    {"ncm_code": "56090090", "ii_rate": 0.18, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.1065, "description": "Arranhador para gatos"},
    {"ncm_code": "57033000", "ii_rate": 0.35, "ipi_rate": 0.10, "pis_rate": 0.021, "cofins_rate": 0.1065, "description": "Tapete com espuma"},
    {"ncm_code": "62160000", "ii_rate": 0.35, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Luvas, Luvas de Pesca"},
    {"ncm_code": "63012000", "ii_rate": 0.35, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.1065, "description": "Kit de Cobertores Pet"},
    {"ncm_code": "63079090", "ii_rate": 0.35, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.1065, "description": "Joelheira"},
    {"ncm_code": "66020000", "ii_rate": 0.18, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Bengala para Escada"},
    {"ncm_code": "73241000", "ii_rate": 0.162, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Cubas"},
    {"ncm_code": "73249000", "ii_rate": 0.144, "ipi_rate": 0.065, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Ducha Chuveiro"},
    {"ncm_code": "73269090", "ii_rate": 0.18, "ipi_rate": 0.05, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Cerca para animais"},
    {"ncm_code": "76169900", "ii_rate": 0.14, "ipi_rate": 0.05, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Ralo pop-up 10x10 e 15x15"},
    {"ncm_code": "83030000", "ii_rate": 0.128, "ipi_rate": 0.0975, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Mine Cofre"},
    {"ncm_code": "84142000", "ii_rate": 0.144, "ipi_rate": 0.0325, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Bomba de ar"},
    {"ncm_code": "84224090", "ii_rate": 0.14, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Selamento a Vacuo"},
    {"ncm_code": "84778090", "ii_rate": 0.112, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.1065, "description": "Caneta 3D"},
    {"ncm_code": "84818019", "ii_rate": 0.144, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.1065, "description": "Torneira"},
    {"ncm_code": "90041000", "ii_rate": 0.18, "ipi_rate": 0.15, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Óculos Esportivo"},
    {"ncm_code": "90191000", "ii_rate": 0.112, "ipi_rate": 0.052, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Kit Ventosa, Pistola de Massagem, Rolo de Massagem e Rolo Vibrador, massageador facial."},
    {"ncm_code": "94049000", "ii_rate": 0.144, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Cama Elevada Pet, Tapete Higiênico, Cama Pet, travesseiro para pescoço"},
    {"ncm_code": "94052100", "ii_rate": 0.144, "ipi_rate": 0.0975, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Luminarias LED"},
    {"ncm_code": "94052900", "ii_rate": 0.144, "ipi_rate": 0.0975, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Abajoures"},
    {"ncm_code": "95069900", "ii_rate": 0.20, "ipi_rate": 0.20, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Joelheira de Compress, Joelheira para Proteção, faixa de proteção, munhequeira"},
    {"ncm_code": "95072000", "ii_rate": 0.18, "ipi_rate": 0.20, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Anzóis"},
    {"ncm_code": "95079000", "ii_rate": 0.20, "ipi_rate": 0.20, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Kits Iscas"},
    {"ncm_code": "96034090", "ii_rate": 0.18, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Kit de Pinceis de maquiagem"},
    {"ncm_code": "84331100", "ii_rate": 0.144, "ipi_rate": 0.0325, "pis_rate": 0.021, "cofins_rate": 0.1065, "description": "Cortador de grama"},
    {"ncm_code": "85167920", "ii_rate": 0.18, "ipi_rate": 0.078, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Air Fryer"},
    {"ncm_code": "85167910", "ii_rate": 0.16, "ipi_rate": 0.078, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "panela de pressão"},
    {"ncm_code": "85166000", "ii_rate": 0.18, "ipi_rate": 0.078, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "forno eletrico"},
    {"ncm_code": "85094010", "ii_rate": 0.16, "ipi_rate": 0.065, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "liquidificador"},
    {"ncm_code": "84798210", "ii_rate": 0.112, "ipi_rate": 0.0, "pis_rate": 0.021, "cofins_rate": 0.1045, "description": "Mixer"},
    {"ncm_code": "85094050", "ii_rate": 0.18, "ipi_rate": 0.065, "pis_rate": 0.021, "cofins_rate": 0.0965, "description": "Mixer"}
]

async def seed():
    async for db in get_async_session():
        print("Seeding NCM Rules...")
        for data in ncm_data:
            # Check if exists
            result = await db.execute(select(NcmTax).where(NcmTax.ncm_code == data["ncm_code"]))
            existing = result.scalars().first()
            if not existing:
                ncm = NcmTax(**data, icms_rate=0.18) # Defaulting to 18% ICMS if not provided
                db.add(ncm)
            else:
                for key, value in data.items():
                    setattr(existing, key, value)
                db.add(existing)
        
        await db.commit()
        print("Done!")
        break

if __name__ == "__main__":
    asyncio.run(seed())
