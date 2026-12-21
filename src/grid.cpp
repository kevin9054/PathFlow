#include "mapf.hpp"
#include <algorithm>
#include <cmath>
#include <fstream>
#include <queue>
#include <stdexcept>
#include <utility>
using namespace std;

namespace pf {
Grid::Grid(vector<string> lines) : rows(move(lines)) {
    if (rows.empty() || rows[0].empty() || rows.size() > 4096 || rows[0].size() > 4096)
        throw invalid_argument("bad grid size");
    h = int(rows.size());
    w = int(rows[0].size());
    for (auto& row : rows) {
        if (int(row.size()) != w) throw invalid_argument("non-rectangular grid");
        for (auto& c : row) {
            if (c == 'G' || c == 'S') c = '.';
            if (c == 'T' || c == '@' || c == 'O' || c == 'W') c = '#';
            if (c != '.' && c != '#') throw invalid_argument("unknown terrain");
            free_count += c == '.';
        }
    }
    adj.resize(w*h);
    for (int v=0; v<w*h; ++v) {
        if (!free(v)) continue;
        for (int u : {v-w, v%w+1<w?v+1:-1, v+w, v%w>0?v-1:-1})
            if (free(u) && manhattan(u,v) == 1) adj[v].push_back(u);
    }
}
bool Grid::free(int v) { return v>=0 && v<w*h && rows[v/w][v%w]=='.'; }
int Grid::cell(int x, int y) {
    if (x<0 || x>=w || y<0 || y>=h) throw invalid_argument("coordinate outside grid");
    return y*w+x;
}
int Grid::manhattan(int u, int v) { return abs(u%w-v%w) + abs(u/w-v/w); }

Path Grid::junction_distance() {
    Path distance(w*h, -1);
    queue<int> q;
    for (int v=0; v<w*h; ++v) {
        if (adj[v].size() < 3) continue;
        q.push(v);
        distance[v]=0;
    }
    while (!q.empty()) {
        int u=q.front();
        q.pop();
        for (int v : adj[u]) if (distance[v]<0) {
            distance[v]=distance[u]+1;
            q.push(v);
        }
    }
    // No branch in this component: mark as maximally constrained.
    for (int v=0; v<w*h; ++v)
        if (free(v) && distance[v]<0) distance[v]=free_count;
    return distance;
}

Grid load_grid(string file) {
    ifstream in(file);
    string a,b,c,d,e;
    int h,w;
    if (!(in >> a >> b >> c >> h >> d >> w >> e) || a!="type" || b!="octile" ||
        c!="height" || d!="width" || e!="map" || w<1 || h<1 || h>4096 || w>4096)
        throw invalid_argument("invalid Moving AI map: "+file);
    vector<string> rows(h);
    for (auto& row: rows)
        if (!(in>>row) || int(row.size())!=w) throw invalid_argument("bad map rows");
    if (in>>a) throw invalid_argument("extra rows");
    return Grid(move(rows));
}
void check_tasks(Grid& g, vector<Task>& tasks) {
    if (tasks.empty()) throw invalid_argument("no agents");
    vector<bool> start(g.w*g.h), goal(g.w*g.h);
    for (auto a : tasks) {
        if (!g.free(a.start) || !g.free(a.goal)) throw invalid_argument("invalid endpoint");
        if (start[a.start] || goal[a.goal]) throw invalid_argument("duplicate start or goal");
        start[a.start]=goal[a.goal]=true;
    }
}
vector<Task> load_tasks(Grid& g, string file, int n, string map_name) {
    ifstream in(file);
    vector<Task> out;
    string tag,name;
    int ver,bucket,w,h,x,y,xx,yy;
    double ignored;
    if (n<1 || n>g.free_count || !(in>>tag>>ver) || tag!="version" || ver!=1)
        throw invalid_argument("bad scenario header or agent count: "+file);
    for (int i=0; i<n; ++i) {
        if (!(in>>bucket>>name>>w>>h>>x>>y>>xx>>yy>>ignored) ||
            w!=g.w || h!=g.h || name!=map_name)
            throw invalid_argument("short or mismatched scenario");
        out.push_back({g.cell(x,y), g.cell(xx,yy)});
    }
    check_tasks(g,out);
    return out;
}
}
