package com.cardarena.history;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface MatchPlayerRepository extends JpaRepository<MatchPlayerEntity, UUID> {

    @Query("""
            SELECT mp FROM MatchPlayerEntity mp
            JOIN FETCH mp.match m
            WHERE mp.user.id = :userId
            ORDER BY m.endedAt DESC
            """)
    List<MatchPlayerEntity> findRecentForUser(@Param("userId") UUID userId);

    @Query("""
            SELECT mp FROM MatchPlayerEntity mp
            WHERE mp.match.id IN :matchIds
            ORDER BY mp.seatIndex ASC
            """)
    List<MatchPlayerEntity> findByMatchIds(@Param("matchIds") List<UUID> matchIds);
}
