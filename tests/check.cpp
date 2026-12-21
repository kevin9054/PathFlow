#include "mapf.hpp"
#include <iostream>
#include <queue>
#include <random>
#include <stdexcept>
using namespace std;
using namespace pf;
void check(bool pass, string name) {
    if (!pass) throw runtime_error("failed: "+name);
}
template<class F> void rejects(F test) {
    try {test();} catch(logic_error&) {return;}
    throw runtime_error("invalid input was accepted");
}
int bfs(Grid& g, Task task) {
    queue<int> q;
    q.push(task.start);
    Path dist(g.w*g.h,-1);
    dist[task.start]=0;
    while (!q.empty()) {
        int u=q.front();
        q.pop();
        for (int v : g.adj[u]) if (dist[v]<0) {
            dist[v]=dist[u]+1;
            q.push(v);
        }
    }
    return dist[task.goal];
}
int main() {
    mt19937 rng(42);
    for (int n=0;n<500;++n) {
        vector<string> lines(12,string(15,'.'));
        for (auto& row : lines) for (auto& c : row) if (rng()%100<32) c='#';
        lines[0][0]=lines[11][14]='.';
        Grid g(lines);
        Task a{0,179};
        check(int(astar(g,a).path.size())-1==bfs(g,a),"A* versus BFS");
    }
    Grid line({"..."});
    Grid column({".",".","."});
    check(column.adj[1].size()==2,"single column");
    vector<Task> cross={{0,2},{2,0}};
    vector<Path> same={{0,1,2},{2,1,0}};
    rejects([&]{validate(line,cross,same,5);});
    vector<Path> swap={{0,1,2},{2,2,1,0}};
    rejects([&]{validate(line,cross,swap,5);});
    check(conflicts(same).vertex==1 && conflicts(swap).swap==1,"conflict types");
    check(solve(line,cross,"fixed",42,10).status=="reservation","blocked exchange");
    vector<Task> follow={{1,2},{0,1}};
    auto a=solve(line,follow,"fixed",42,3);
    check(a.status=="ok" && a.metrics.soc==2,"following legal");
    vector<Task> stationary={{1,1},{0,2}};
    auto b=solve(line,stationary,"fixed",42,2);
    check(b.status=="ok" && b.paths[0].size()==1 && b.metrics.soc==2,"disappear at target");
    check(solve(line,stationary,"fixed",42,1).status=="horizon","timeout");
    Grid blocked({".#."});
    check(solve(blocked,cross,"fixed",42,5).status=="unreachable","unreachable");
    vector<Task> duplicates={{0,1},{0,2}};
    rejects([&]{check_tasks(line,duplicates);});
    vector<Path> teleport={{0,2},{2,0}};
    rejects([&]{validate(line,cross,teleport,3);});
    Grid bay({"#.###","....."});
    vector<Task> pair={{5,9},{9,5}};
    auto c=solve(bay,pair,"topology",42,30);
    check(c.status=="ok" && c.order[0]==1 && c.metrics.makespan==7 &&
          c.metrics.soc==11 && c.metrics.avg_wait==0.5 && c.metrics.p95_delay==3,"bay");
    cout<<"500 A*/BFS comparisons, collision, endpoint, order and metric checks passed\n";
}
