<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Change column type from TEXT to LONGTEXT to support larger images
        DB::statement('ALTER TABLE users MODIFY profile_image LONGTEXT NULL');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Change column type back to TEXT
        DB::statement('ALTER TABLE users MODIFY profile_image TEXT NULL');
    }
};
