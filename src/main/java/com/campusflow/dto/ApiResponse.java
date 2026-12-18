package com.campusflow.dto;

import java.time.Instant;
import java.util.List;

public record ApiResponse<T>(
		boolean success,
		String message,
		T data,
		List<ApiError> errors,
		Instant timestamp) {

	public static <T> ApiResponse<T> success(String message, T data) {
		return new ApiResponse<>(true, message, data, List.of(), Instant.now());
	}

	public static ApiResponse<Void> failure(String message) {
		return new ApiResponse<>(false, message, null, List.of(), Instant.now());
	}

	public static ApiResponse<Void> validationFailure(String message, List<ApiError> errors) {
		return new ApiResponse<>(false, message, null, List.copyOf(errors), Instant.now());
	}
}
