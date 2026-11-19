"""
Cost Overrides for Pareto ERP
==============================

This module provides real-world product costs provided manually by the user,
overriding the often incorrect or zeroed out data from the legacy SQL Server ERP.
"""

# SKU -> Correct Cost (BRL)
COST_OVERRIDES = {
    "103943": 29.71,
    "5002": 124.13,
    "106964": 12.90,
    "102948": 23.14,
    "105031": 66.12,
    "105030": 65.66,
    "101016": 28.18,
    "102978": 44.10,
    "102014": 103.13,
    "102006": 25.95,
    "105029": 67.57,
    "105016": 65.70,
    "101015": 73.93,
    "102013": 86.82,
    "5003": 121.06,
    "106965": 16.99,
    "106966": 48.23,
    "102952": 35.36,
    "101965": 85.31,
    "102016": 86.59,
    "102979": 97.42,
    "5001": 241.00,
    "102972": 86.84,
    "105028": 45.58,
    "102973": 63.25,
    "101008": 42.10,
    "102012": 38.24,
    "105026": 52.58,
    "101017": 60.09,
    "102935": 94.38,
    "102947": 42.73,
    "102007": 10.80,
    "102002": 86.59,
    "102011": 61.02,
    "107699": 22.07,
    "105019": 67.36,
    "5000": 228.00,
    "103291": 14.23,
    "102916": 66.94,
    "102019": 170.72,
    "102949": 67.68,
    "105020": 73.57,
    "105017": 86.22,
    "105022": 119.98,
    "102020": 33.65,
    "103990": 54.01,
    "102003": 94.41,
    "105032": 135.72,
    "105033": 45.29,
    "105034": 70.25,
    "105036": 87.21,
    "105037": 17.98,
    "102021": 21.51,
    "105038": 90.33,
    "103018": 19.11,
    "102701": 194.17,
    "105035": 80.69,
    "103992": 54.01,
    "101966": 30.81,
    "105021": 35.69,
    "102981": 53.97,
    "105010": 9.60,
    "105013": 105.40,
    "102976": 129.87,
    "105006": 13.73,
    "105005": 13.73,
    "102988": 236.61,
    "102954": 13.35,
    "103002": 104.09,
    "105003": 11.82,
    "105063": 32.76,
    "102009": 289.85,
    "105024": 63.87,
    "105011": 1.45,
    "105009": 2.92,
    "105007": 8.33,
    "102974": 111.24,
    "105018": 80.18,
    "102934": 117.57,
    "105027": 58.93,
    "103982": 40.45,
    "103991": 54.01,
    "102001": 87.95,
    "101009": 13.00,
    "102958": 15.19,
    "102975": 105.22,
    "101961": 111.11,
    "103953": 67.05,
    "102985": 58.52,
    "103987": 26.59,
    "103017": 114.77,
    "102955": 17.76,
    "102018": 20.22,
    "103004": 38.13,
    "105025": 45.22,
    "102983": 157.33,
    "103970": 28.20,
    "103981": 43.19,
    "102989": 311.25,
    "102017": 241.47,
    "103955": 203.20,
    "103013": 11.00,
    "102915": 400.00,
    "103014": 11.00,
    "102959": 400.00,
    "5004": 54.03,
    "5005": 54.03,
    "5006": 76.89,
    "5007": 76.89,
    "5008": 39.59,
    "5009": 39.59,
    "5010": 62.29,
    "5011": 62.29,
    "5012": 84.95,
    "5013": 85.31,
    "5014": 152.40,
    "5015": 151.82,
    "5016": 101.34,
    "5017": 101.34,
    "5018": 77.23,
    "5019": 77.85,
    # Kits Novoon (Air Fryer + Mixer)
    "5020": 363.69,  # Kit Air Fryer 12L + Mixer Inox Completo 127V
    "5021": 363.69,  # Kit Air Fryer 12L + Mixer Inox Completo 220V
    "5022": 204.01,  # Kit Air Fryer 4.5L Digital + Mixer Inox Completo 127V
    "5023": 204.01,  # Kit Air Fryer 4.5L Digital + Mixer Inox Completo 220V
    "5026": 157.20,  # Kit Air Fryer 2.5L + Mixer Inox Completo 127V
    "5027": 157.20,  # Kit Air Fryer 2.5L + Mixer Inox Completo 220V
    "5029": 128.80,  # Kit Air Fryer 2L + Mixer Inox Completo 127V
    "5030": 128.80,  # Kit Air Fryer 2L + Mixer Inox Completo 220V
    "5032": 180.60,  # Kit Air Fryer 4.5L Analógica + Mixer Inox Completo 127V
    "5033": 180.60,  # Kit Air Fryer 4.5L Analógica + Mixer Inox Completo 220V
    "5035": 230.59,  # Kit Air Fryer 8L + Mixer Inox Completo 127V
    "5036": 230.59,  # Kit Air Fryer 8L + Mixer Inox Completo 220V
    "5038": 189.28,  # Kit Air Fryer 4.5L Digital + Mixer Plástico Completo 127V
    "5039": 189.28,  # Kit Air Fryer 4.5L Digital + Mixer Plástico Completo 220V
    "5041": 348.96,  # Kit Air Fryer 12L + Mixer Plástico Completo 127V
    "5042": 348.96,  # Kit Air Fryer 12L + Mixer Plástico Completo 220V
    "5044": 142.47,  # Kit Air Fryer 2.5L + Mixer Plástico Completo 127V
    "5045": 142.47,  # Kit Air Fryer 2.5L + Mixer Plástico Completo 220V
    "5047": 114.34,  # Kit Air Fryer 2L + Mixer Plástico Completo 127V
    "5048": 114.34,  # Kit Air Fryer 2L + Mixer Plástico Completo 220V
    "5050": 165.87,  # Kit Air Fryer 4.5L Analógica + Mixer Plástico Completo 127V
    "5051": 165.87,  # Kit Air Fryer 4.5L Analógica + Mixer Plástico Completo 220V
    "5053": 215.86,  # Kit Air Fryer 8L + Mixer Plástico Completo 127V
    "5054": 215.86,  # Kit Air Fryer 8L + Mixer Plástico Completo 220V
    # Evans Overrides (AnimoShop Dev)
    "107001": 879.01,  # CORTADORA DE GRAMA EVANS - PE21N170S
    "107002": 970.65,  # CORTADORA DE GRAMA EVANS - PE21N170RH
    "107003": 277.26,  # BOMBA PRESSURIZADA EVANS - BP200W-A
    "107004": 353.77,  # BOMBA PRESSURIZADORA EVANS - BP400W-A
    "107005": 252.78,  # BOMBA D'ÁGUA EVANS - BP1ME025
}


def get_cost_for_sku(sku: str, fallback_cost: float = 0.0) -> float:
    """
    Returns the corrected cost for a given SKU.
    If no override exists, returns the fallback_cost.
    """
    if not sku:
        return fallback_cost
        
    clean_sku = str(sku).strip()
    return COST_OVERRIDES.get(clean_sku, fallback_cost)
