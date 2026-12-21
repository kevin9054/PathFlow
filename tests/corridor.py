"""Independent joint BFS certifies feasibility. Run the C++ program for each order."""
from collections import Counter, deque
import csv
from pathlib import Path
import json
import subprocess
import sys
from tempfile import TemporaryDirectory

def exact(n, p):
    # top row is blocked except the one bay with ID n in this graph.
    def moves(x, goal):
        if x in (-1, goal):
            return [-1]
        if x == n:
            return [n, p]
        return [v for v in (x-1, x, x+1) if 0 <= v < n] + ([n] if x == p else [])
    todo = deque([(0, n-1, 0)])
    seen = {(0, n-1)}
    while todo:
        x, y, t = todo.popleft()
        if x in (-1, n-1) and y in (-1, 0):
            return t
        for a in moves(x, n-1):
            for b in moves(y, 0):
                if a == b or (a, b) == (y, x) or (a, b) in seen:
                    continue
                seen.add((a, b))
                todo.append((a, b, t+1))
    return None

def run(binary, folder):
    m, s = folder/'hall.map', folder/'hall.scen'
    for n in range(5,12):
        s.write_text(f'version 1\n0 hall.map {n} 2 0 1 {n-1} 1 {n-1}\n'
                     f'0 hall.map {n} 2 {n-1} 1 0 1 {n-1}\n')
        for p in range(1,n-1):
            top='@'*p+'.'+'@'*(n-p-1)
            m.write_text(f'type octile\nheight 2\nwidth {n}\nmap\n{top}\n{"."*n}\n')
            row=dict(length=n, bay_x=p, optimal_makespan=exact(n,p))
            for method in ('fixed','near','topology'):
                cmd=[binary,'--map',m,'--scenario',s,'--limit','30','--strategy',method]
                result=json.loads(subprocess.check_output(cmd))
                row[method]=int(result['status']=='ok')
            if not row['optimal_makespan'] or (row['topology']==0)!=(2*p==n-1):
                raise AssertionError(row)
            yield row

if __name__=='__main__':
    with TemporaryDirectory() as tmp:
        rows=list(run(sys.argv[1], Path(tmp)))
    totals=Counter()
    for row in rows:
        totals.update({k:row[k] for k in ('fixed','near','topology')})
    if len(rows)!=42 or totals!=dict(fixed=19,near=0,topology=38):
        raise AssertionError(totals)
    print(len(rows),totals)
    if len(sys.argv)>2:
        with open(sys.argv[2],'w',newline='') as f:
            writer=csv.DictWriter(f,fieldnames=rows[0])
            writer.writeheader()
            writer.writerows(rows)
