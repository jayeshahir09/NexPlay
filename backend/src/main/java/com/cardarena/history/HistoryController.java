package com.cardarena.history;

import com.cardarena.auth.AuthenticatedUser;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class HistoryController {

    private final HistoryService historyService;

    public HistoryController(HistoryService historyService) {
        this.historyService = historyService;
    }

    @GetMapping("/history/me")
    public List<HistoryService.MatchHistoryItem> myHistory(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(name = "gameType", required = false, defaultValue = "ALL") String gameType
    ) {
        return historyService.getHistoryForUser(user.id(), gameType);
    }

    @GetMapping("/stats/me")
    public HistoryService.StatsView myStats(@AuthenticationPrincipal AuthenticatedUser user) {
        return historyService.getStatsForUser(user.id());
    }

    @GetMapping("/leaderboard")
    public List<HistoryService.LeaderboardEntry> leaderboard(
            @RequestParam(name = "limit", required = false, defaultValue = "20") int limit
    ) {
        return historyService.getLeaderboard(limit);
    }
}
