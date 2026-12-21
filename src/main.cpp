#include "mapf.hpp"
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <stdexcept>
using namespace std;
using namespace pf;

void integers(ostream& f, Path& a) {
    f<<"[";
    for (size_t i=0;i<a.size();++i) f<<(i?",":"")<<a[i];
    f<<"]";
}
void output(ostream& f, Grid& grid, vector<Task>& tasks, Result& r, string method,
            unsigned seed, int limit, bool replay) {
    f<<fixed<<setprecision(6)
     <<"{\"status\":\""<<r.status<<"\",\"strategy\":\""<<method<<"\",\"agents\":"
     <<tasks.size()<<",\"seed\":"<<seed<<",\"limit\":"<<limit<<",\"failed\":"<<r.failed
     <<",\"free\":"<<grid.free_count<<",\"prep_ms\":"<<r.prep_ms
     <<",\"plan_ms\":"<<r.planning_ms<<",\"total_ms\":"<<r.prep_ms+r.planning_ms
     <<",\"static_expanded\":"<<r.static_expanded<<",\"expanded\":"<<r.expanded
     <<",\"initial_vertex\":"<<r.initial.vertex<<",\"initial_swap\":"<<r.initial.swap;
    if (r.status=="ok") {
        auto m=r.metrics;
        f<<",\"makespan\":"<<m.makespan<<",\"soc\":"<<m.soc<<",\"avg_wait\":"<<m.avg_wait
         <<",\"avg_delay\":"<<m.avg_delay<<",\"p95_delay\":"<<m.p95_delay;
    }
    if (replay) {
        f<<",\"grid\":[";
        for (int y=0;y<grid.h;++y) f<<(y?",":"")<<"\""<<grid.rows[y]<<"\"";
        f<<"],\"tasks\":[";
        for (size_t i=0;i<tasks.size();++i)
            f<<(i?",":"")<<"["<<tasks[i].start<<","<<tasks[i].goal<<"]";
        f<<"],\"order\":";
        integers(f,r.order);
        f<<",\"distances\":";
        integers(f,r.distances);
        f<<",\"paths\":[";
        for (size_t i=0;i<r.paths.size();++i) {
            if (i) f<<",";
            integers(f,r.paths[i]);
        }
        f<<"]";
    }
    f<<"}\n";
    if (!f) throw runtime_error("output error");
}
int main(int argc, char** argv) {
    try {
        if (argc==1 || string(argv[1])=="--help") {
            cout<<"pathflow --map FILE.map --scenario FILE.scen --agents N "
                <<"[--strategy fixed|random|shortest|longest|topology|near|c|dc|dl|cl|dcl] "
                <<"[--seed 42] [--limit 256] [--replay FILE.json]\n";
            return argc==1?2:0;
        }
        map<string,string> opt={{"--map",""},{"--scenario",""},{"--agents","2"},
            {"--strategy","topology"},{"--seed","42"},{"--limit","256"},{"--replay",""}};
        for (int i=1; i<argc; i+=2) {
            if (i+1==argc || !opt.count(argv[i])) throw invalid_argument("bad option");
            opt[argv[i]]=argv[i+1];
        }
        int n=stoi(opt["--agents"]),limit=stoi(opt["--limit"]);
        unsigned seed=stoul(opt["--seed"]);
        string method=opt["--strategy"];
        Grid grid=load_grid(opt["--map"]);
        auto tasks=load_tasks(grid,opt["--scenario"],n,filesystem::path(opt["--map"]).filename().string());
        auto r=solve(grid,tasks,method,seed,limit);
        if (!opt["--replay"].empty()) {
            ofstream file(opt["--replay"]);
            if (!file) throw runtime_error("cannot write replay");
            output(file,grid,tasks,r,method,seed,limit,true);
        }
        output(cout,grid,tasks,r,method,seed,limit,false);
        return 0; // Search failures are data. Invalid inputs or invalid plans exit nonzero.
    } catch (exception& e) {
        cerr<<e.what()<<"\n";
        return 2;
    }
}
