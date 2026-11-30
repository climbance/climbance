import json

import gateway

schema: list[dict] = []


def prepare(given, seed):
    schema.extend(given)


def instructions():
    lines = [f"- {f['name']} ({f['type']}): {f['description']}" for f in schema]
    return (
        "Fill each field from the document between the tags.\n"
        + "\n".join(lines)
        + "\nWrite dates as YYYY-MM-DD. Use null for a field the document does not state."
    )


def verify(document, fields):
    # a name the document does not hold was not read from it
    return {
        name: None
        if isinstance(value, str) and name == "vendor" and value.lower() not in document.lower()
        else value
        for name, value in fields.items()
    }


def extract(document):
    reply = gateway.generate(f"{instructions()}\n<document>\n{document}\n</document>")
    return verify(document, json.loads(reply))
