package com.campusflow.controller;

import com.campusflow.dto.ApiResponse;
import com.campusflow.dto.HealthStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class HealthController {

	private static final String API_VERSION = "v1";

	private final String applicationName;

	public HealthController(@Value("${spring.application.name:campusflow}") String applicationName) {
		this.applicationName = applicationName;
	}

	@GetMapping("/health")
	public ResponseEntity<ApiResponse<HealthStatus>> getHealth() {
		HealthStatus healthStatus = new HealthStatus("UP", applicationName, API_VERSION);
		return ResponseEntity.ok(ApiResponse.success("Application is available", healthStatus));
	}
}
