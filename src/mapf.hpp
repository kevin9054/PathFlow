#pragma once
#include <cstdint>
#include <string>
#include <vector>

namespace pf {
using Path = std::vector<int>; // row-major cell IDs, including the start at t=0
struct Task { int start, goal; };

struct Grid {
    int w, h, free_count = 0;
    std::vector<std::string> rows;
    std::vector<Path> adj;
    explicit Grid(std::vector<std::string> lines);
    bool free(int v);
    int cell(int x, int y);
    int manhattan(int u, int v);
    Path junction_distance();
};
Grid load_grid(std::string file);
std::vector<Task> load_tasks(Grid& g, std::string file, int n, std::string map_name);
void check_tasks(Grid& g, std::vector<Task>& tasks);

struct Reservations {
    int cells, horizon;
    // incoming[t, v] is the predecessor of the NPC occupying v at t, or -1.
    Path incoming;
    Reservations(int n, int limit);
    void add(Path& path);
    bool permits(int u, int v, int t);
};
struct Search {
    Path path;
    long long expanded = 0;
    std::string status = "ok";
};
Search astar(Grid& grid, Task task, Reservations* table = nullptr);

struct Conflicts { int vertex = 0, swap = 0; };
Conflicts conflicts(std::vector<Path>& paths);
void validate(Grid& grid, std::vector<Task>& tasks, std::vector<Path>& paths, int limit);
struct Metrics {
    int makespan = 0, soc = 0, p95_delay = 0;
    double avg_wait = 0, avg_delay = 0;
};
Metrics measure(std::vector<Path>& paths, Path& lengths);
struct Result {
    std::string status = "ok";
    int failed = -1;
    Path order, distances, junction, demand;
    std::vector<Path> paths;
    Conflicts initial;
    long long expanded = 0, static_expanded = 0;
    double prep_ms = 0, planning_ms = 0;
    Metrics metrics;
};
Result solve(Grid& grid, std::vector<Task>& tasks, std::string strategy,
             uint32_t seed, int limit);
}
