#include "mapf.hpp"
#include <algorithm>
#include <map>
#include <stdexcept>
using namespace std;

namespace pf {
Conflicts conflicts(vector<Path>& paths) {
    Conflicts result;
    map<pair<int,int>,int> occupied;
    map<vector<int>,int> moves;
    for (auto& path : paths) {
        for (int t=0; t<int(path.size()); ++t) {
            int v=path[t];
            result.vertex+=occupied[{t,v}]++;
            if (t && path[t-1]!=v) {
                result.swap+=moves[{t,v,path[t-1]}];
                ++moves[{t,path[t-1],v}];
            }
        }
    }
    return result;
}
void validate(Grid& g, vector<Task>& tasks, vector<Path>& paths, int limit) {
    if (tasks.size()!=paths.size()) throw logic_error("missing agents");
    for (int i=0;i<int(tasks.size());++i) {
        auto& p=paths[i];
        if (p.empty() || p.front()!=tasks[i].start || p.back()!=tasks[i].goal ||
            int(p.size())-1>limit) throw logic_error("bad endpoints or time");
        for (int t=0; t<int(p.size()); ++t) {
            if (!g.free(p[t]) || (t && (g.manhattan(p[t-1],p[t])>1 || p[t-1]==tasks[i].goal)))
                throw logic_error("bad step or late departure");
        }
    }
    auto c=conflicts(paths);
    if (c.vertex || c.swap) throw logic_error("conflicting solution");
}
Metrics measure(vector<Path>& paths, Path& lengths) {
    Metrics m;
    Path delays;
    for (int i=0;i<int(paths.size());++i) {
        auto& p=paths[i];
        int arrival=int(p.size())-1;
        m.makespan=max(m.makespan,arrival);
        m.soc+=arrival;
        delays.push_back(arrival-lengths[i]);
        m.avg_delay+=delays.back();
        for (int t=1;t<=arrival;++t) m.avg_wait+=p[t]==p[t-1];
    }
    sort(delays.begin(),delays.end());
    m.p95_delay=delays[(95*delays.size()+99)/100-1];
    m.avg_delay/=paths.size();
    m.avg_wait/=paths.size();
    return m;
}
}
