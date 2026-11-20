"""Validate graph edges, cyclomatic complexity and independent path vectors.

This checks worksheet mathematics, not dynamic production-code instrumentation.
Execution evidence comes from matching-basis-path.test.ts and saved test logs.
"""
import json
from fractions import Fraction
from pathlib import Path


def rank(rows):
    matrix = [[Fraction(x) for x in row] for row in rows]
    pivot = 0
    for col in range(len(matrix[0])):
        selected = next((i for i in range(pivot, len(matrix)) if matrix[i][col]), None)
        if selected is None:
            continue
        matrix[pivot], matrix[selected] = matrix[selected], matrix[pivot]
        divisor = matrix[pivot][col]
        matrix[pivot] = [x / divisor for x in matrix[pivot]]
        for i in range(len(matrix)):
            if i != pivot:
                factor = matrix[i][col]
                matrix[i] = [a - factor * b for a, b in zip(matrix[i], matrix[pivot])]
        pivot += 1
        if pivot == len(matrix):
            break
    return pivot


graphs = json.loads(Path(__file__).with_name("graphs.json").read_text())
for name, graph in graphs.items():
    edges = [tuple(edge) for edge in graph["edges"]]
    nodes = {node for edge in edges for node in edge}
    complexity = len(edges) - len(nodes) + 2
    rows = []
    for path_id, path in graph["paths"].items():
        assert path[0] == "S" and path[-1] == "X", path_id
        vector = [0] * len(edges)
        for edge in zip(path, path[1:]):
            assert edge in edges, (path_id, edge)
            vector[edges.index(edge)] += 1
        rows.append(vector)
    assert len(rows) == complexity == rank(rows), name
    assert all(any(row[i] for row in rows) for i in range(len(edges))), name
    print(f"{name}: E={len(edges)}, N={len(nodes)}, V(G)={complexity}; "
          f"{len(rows)} valid paths, vector rank={rank(rows)}, all graph edges covered: PASS")
