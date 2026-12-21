#include "mapf.hpp"
#include <algorithm>
#include <array>
#include <chrono>
#include <functional>
#include <numeric>
#include <queue>
#include <stdexcept>
#include <unordered_map>
using namespace std;

namespace pf {
Reservations::Reservations(int n, int limit) : cells(n), horizon(limit) {
    if (n<1 || limit<0 || (1LL+limit)*n>32000000)
        throw invalid_argument("invalid or oversized reservation table");
    incoming.assign(n*(1+limit),-1);
}
void Reservations::add(Path& path) {
    for (int t=0; t<int(path.size()); ++t)
        incoming.at(t*cells+path[t]) = t ? path[t-1] : path[t];
}
bool Reservations::permits(int u, int v, int t) {
    // Move u -> v from t to t+1. Check both arrival and the reverse edge.
    int offset=(t+1)*cells;
    return incoming[offset+v]<0 && incoming[offset+u]!=v;
}

Search astar(Grid& g, Task a, Reservations* r) {
    Search out;
    int n=g.w*g.h;
    if (r && (r->cells!=n || r->incoming[a.start]>=0)) {
        out.status="blocked_start";
        return out;
    }
    // Lexicographic queue: f, h, cell. Arrival time is f-h.
    using Key=array<int,3>;
    priority_queue<Key,vector<Key>,greater<Key>> q;
    int h0=g.manhattan(a.start,a.goal);
    q.push({h0,h0,a.start});
    // In space-time all paths to a state cost t, so first discovery wins.
    unordered_map<int,int> pred;
    Path dist,prev;
    if (r) pred.emplace(a.start,-1);
    else {
        dist.assign(n,-1);
        prev.assign(n,-1);
        dist[a.start]=0;
    }
    bool truncated=false;
    while (!q.empty()) {
        auto [f,h,u]=q.top();
        q.pop();
        int t=f-h;
        if (!r && dist[u]!=t) continue;
        ++out.expanded;
        int id=r ? t*n+u : u;
        if (u==a.goal) {
            while (id!=-1) {
                out.path.push_back(id%n);
                id=r ? pred.at(id) : prev[id];
            }
            reverse(out.path.begin(),out.path.end());
            return out;
        }
        if (r && t==r->horizon) { truncated=true; continue; }
        auto visit=[&](int v) {
            if (r) {
                if (!r->permits(u,v,t)) return;
                if (!pred.emplace((t+1)*n+v,id).second) return;
            } else {
                if (dist[v]>=0 && dist[v]<=t+1) return;
                dist[v]=t+1;
                prev[v]=u;
            }
            int hv=g.manhattan(v,a.goal);
            q.push({t+1+hv,hv,v});
        };
        for (int v : g.adj[u]) visit(v);
        if (r) visit(u);
    }
    out.status = !r ? "unreachable" : (truncated ? "horizon" : "reservation");
    return out;
}

static void prioritize(Grid& g, vector<Task>& tasks, string method, uint32_t seed,
                       vector<Path>& raw, Result& out) {
    int k=int(tasks.size());
    auto& order=out.order;
    order.resize(k);
    iota(order.begin(),order.end(),0);
    if (method=="fixed") return;
    if (method=="random") {
        if (!seed) throw invalid_argument("random seed must be nonzero");
        for (int i=k-1;i>0;--i) {
            seed^=seed<<13; seed^=seed>>17; seed^=seed<<5;
            swap(order[i],order[seed%(i+1)]);
        }
        return;
    }
    // D = junction distance, C = mean path demand, L = independent length.
    vector<double> score(k);
    auto feature=[&](vector<double> values, double weight) {
        auto bounds=minmax_element(values.begin(),values.end());
        double lo=*bounds.first, span=*bounds.second-lo;
        if (span>0) for (int i=0;i<k;++i) score[i]+=weight*((values[i]-lo)/span);
    };
    if (method=="topology") method="d";
    if (method=="longest") method="l";
    if (method=="shortest") method="s";
    vector<string> allowed={"s","d","l","c","dc","dl","cl","dcl","near"};
    if (find(allowed.begin(),allowed.end(),method)==allowed.end())
        throw invalid_argument("unknown strategy");
    if (method.find('d')!=string::npos || method=="near") {
        out.junction=g.junction_distance();
        vector<double> d;
        for (auto a:tasks) d.push_back(out.junction[a.start]);
        feature(d,method=="near"?-5:5);
    }
    if (method.find('c')!=string::npos) {
        out.demand.assign(g.w*g.h,0);
        for (auto& path : raw) for (int v : path) ++out.demand[v];
        vector<double> c;
        for (auto& path : raw) {
            double sum=0;
            for (int v : path) sum+=out.demand[v];
            c.push_back(sum/path.size());
        }
        feature(c,3);
    }
    if (method.find('l')!=string::npos || method=="s") {
        vector<double> lengths(out.distances.begin(),out.distances.end());
        feature(lengths,method=="s"?-2:2);
    }
    stable_sort(order.begin(),order.end(),[&](int a,int b){return score[a]>score[b];});
}

Result solve(Grid& g, vector<Task>& tasks, string strategy, uint32_t seed, int limit) {
    using Clock=chrono::steady_clock;
    check_tasks(g,tasks);
    auto start=Clock::now();
    Result out;
    vector<Path> raw;
    int count=int(tasks.size());
    out.paths.resize(count);
    for (int i=0;i<count;++i) {
        auto solo=astar(g,tasks[i]);
        out.static_expanded+=solo.expanded;
        if (solo.status!="ok") {
            out.status=solo.status;
            out.failed=i;
            out.prep_ms=chrono::duration<double,milli>(Clock::now()-start).count();
            return out;
        }
        out.distances.push_back(int(solo.path.size())-1);
        raw.push_back(move(solo.path));
    }
    prioritize(g,tasks,strategy,seed,raw,out);
    auto split=Clock::now();
    Reservations r(g.w*g.h,limit);
    for (int i : out.order) {
        auto found=astar(g,tasks[i],&r);
        out.expanded+=found.expanded;
        if (found.status!="ok") {
            out.status=found.status;
            out.failed=i;
            break;
        }
        r.add(found.path);
        out.paths[i]=move(found.path);
    }
    auto end=Clock::now();
    out.prep_ms=chrono::duration<double,milli>(split-start).count();
    out.planning_ms=chrono::duration<double,milli>(end-split).count();
    // Diagnostics and independent solution checking are outside the timer.
    out.initial=conflicts(raw);
    if (out.status=="ok") {
        validate(g,tasks,out.paths,limit);
        out.metrics=measure(out.paths,out.distances);
    }
    return out;
}
}
