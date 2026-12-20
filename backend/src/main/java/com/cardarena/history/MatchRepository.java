package com.cardarena.history;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface MatchRepository extends JpaRepository<MatchEntity, UUID> {}
