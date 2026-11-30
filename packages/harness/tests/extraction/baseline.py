import json

import gateway

fields: list[str] = []


def prepare(schema, seed):
    fields.extend(field["name"] for field in schema)


def extract(document):
    # no format and no rule for a field the document leaves out
    reply = gateway.generate(f"Extract {', '.join(fields)} as JSON.\nDocument:\n{document}")
    return json.loads(reply)
