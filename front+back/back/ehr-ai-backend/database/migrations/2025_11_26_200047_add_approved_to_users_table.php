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
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('approved')->default(true)->after('role');
        });

        // Set all existing users as approved
        DB::table('users')->update(['approved' => true]);
        
        // Set new doctors and pharmacists as pending approval (but keep existing ones approved)
        // This will only affect new registrations after this migration
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('approved');
        });
    }
};

