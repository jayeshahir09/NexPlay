package com.cardarena.history;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PlayerStatsRepository extends JpaRepository<PlayerStatsEntity, UUID> {
    List<PlayerStatsEntity> findAllByOrderByGamesWonDescTotalPointsDesc(Pageable pageable);
}
