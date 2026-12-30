package com.friendshiphigh;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class FriendshipHighBackendApplication {

	public static void main(String[] args) {
		SpringApplication.run(FriendshipHighBackendApplication.class, args);
	}

}
