import os
from meilisearch import Client

MEILISEARCH_URL = os.getenv("MEILISEARCH_URL", "http://localhost:7700")
MEILISEARCH_MASTER_KEY = os.getenv("MEILISEARCH_MASTER_KEY", "pareto_master_key_super_secret")

def get_meili_client() -> Client:
    return Client(MEILISEARCH_URL, MEILISEARCH_MASTER_KEY)

def init_meilisearch():
    client = get_meili_client()
    # Create the universal search index if it doesn't exist
    client.create_index('universal_search', {'primaryKey': 'id'})
    
    # Configure the index
    index = client.index('universal_search')
    index.update_settings({
        'searchableAttributes': [
            'title',
            'subtitle',
        ],
        'filterableAttributes': [
            'type'
        ],
        'sortableAttributes': [
            'type'
        ]
    })

def add_documents_to_search(documents: list[dict]):
    """
    Format of a document:
    {
        "id": "unique_string_id", # e.g. "product_123"
        "type": "operation" | "container" | "task" | "product" | "sale",
        "title": "Main text to search",
        "subtitle": "Secondary text",
        "url": "/path/to/resource"
    }
    """
    client = get_meili_client()
    index = client.index('universal_search')
    if documents:
        index.add_documents(documents)
